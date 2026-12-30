import {
  BadGatewayException, BadRequestException, Inject, Injectable, NotFoundException, ServiceUnavailableException,
} from '@nestjs/common';
import { createHash } from 'node:crypto';
import { z } from 'zod';
import { ENV, type Environment } from './config';
import { sha, sourcePath, type SourceKind, type SourceMapping } from './github-import-contracts';

const metadata = z.object({ private: z.boolean(), default_branch: z.string().min(1) });
const branchCommit = z.object({ sha, commit: z.object({ tree: z.object({ sha }) }) });
const treeResponse = z.object({
  truncated: z.boolean(),
  tree: z.array(z.object({ path: z.string(), type: z.string(), mode: z.string(), sha, size: z.number().optional() })),
});
const maxFileBytes = 512 * 1024;
const subjects: Record<string, string> = { chem: 'Chemistry', phy: 'Physics', bio: 'Biology', math: 'Mathematics', eco: 'Economics' };
const kinds: Record<string, SourceKind> = {
  mcq: 'mcq', true_false: 'true_false', fill_blank: 'fill_blank', blank: 'fill_blank',
  initial: 'fill_blank', initial_letter: 'fill_blank', formula: 'formula', definition: 'definition',
};
const grammarNames = /^(grammar_|active_passive_voice\.|after_ving\.|as_and_like\.|as_as\.|as_if_as_though\.|as_soon_as_no_sooner\.|before_ving\.)/i;

export function describeSource(path: string): { mapping: SourceMapping | null; kind: SourceKind; inferredGrade: boolean } {
  const name = path.split('/').at(-1)!;
  if (path.toLowerCase().startsWith('notes/')) return { mapping: null, kind: 'notes', inferredGrade: false };
  const match = /^(?:g(10|11|12)_)?(chem|phy|bio|math|eco)_chapter_(\d+)(?:_(\d+(?:\.\d+)+))?_(mcq|true_false|fill_blank|blank|formula|definition)\.json$/i.exec(name);
  const directoryGrade = /^quizzes\/g(10|11|12)\//i.exec(path)?.[1];
  const suffix = /_(mcq|true_false|fill_blank|blank|initial_letter|initial|formula|definition)\.json$/i.exec(name)?.[1]?.toLowerCase();
  const kind = suffix ? kinds[suffix]! : grammarNames.test(name) ? 'grammar' : 'other';
  if (!match || (directoryGrade && match[1] && directoryGrade !== match[1]) ||
      (match[4] && !match[4].startsWith(match[3]! + '.'))) {
    return { mapping: null, kind, inferredGrade: false };
  }
  const explicitGrade = directoryGrade ?? match[1];
  return {
    mapping: {
      grade: (explicitGrade ?? '12') as SourceMapping['grade'], subject: subjects[match[2]!.toLowerCase()]!,
      chapter: match[3]!, subsection: match[4] ?? null,
    },
    kind, inferredGrade: !explicitGrade,
  };
}

export function sourceLink(repository: string, commit: string, path: string) {
  return repository + '/blob/' + commit + '/' + encodedPath(path);
}

function encodedPath(path: string) {
  return path.split('/').map(encodeURIComponent).join('/');
}

type ListedFile = { path: string; sha: string; size?: number };

@Injectable()
export class GitHubQuestionSource {
  constructor(@Inject(ENV) private readonly config: Environment) {}

  async discover(repository: string) {
    const base = this.apiBase(repository);
    const { default_branch: branch } = await this.publicRepository(base);
    const head = await this.api(branchCommit, base + '/commits/' + encodeURIComponent(branch));
    const files = await this.tree(base, head.commit.tree.sha);
    return {
      repository, branch, commit: head.sha, treeSha: head.commit.tree.sha,
      files: files.map(({ path }) => ({ path, url: sourceLink(repository, head.sha, path), ...describeSource(path) })),
    };
  }

  async pinnedFiles(repository: string, treeSha: string) {
    return new Map((await this.tree(this.apiBase(repository), treeSha)).map((file) => [file.path, file]));
  }

  async download(repository: string, commit: string, file: ListedFile): Promise<unknown[]> {
    if (file.size !== undefined && file.size > maxFileBytes) throw new BadRequestException('This file exceeds the 512 KiB limit');
    const repo = new URL(repository).pathname;
    const bytes = await this.get('https://raw.githubusercontent.com' + repo + '/' + commit + '/' + encodedPath(file.path), maxFileBytes);
    const blob = createHash('sha1').update('blob ' + bytes.length + '\0').update(bytes).digest('hex');
    if (blob !== file.sha) throw new BadGatewayException('The downloaded file does not match the pinned GitHub tree');
    let value: unknown;
    try {
      value = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
    } catch {
      throw new BadRequestException('Expected a UTF-8 JSON array. The file contains malformed JSON or text.');
    }
    if (file.path.toLowerCase().startsWith('notes/') && value && typeof value === 'object' &&
        typeof (value as Record<string, unknown>).content === 'string') return [value];
    if (!Array.isArray(value)) throw new BadRequestException('Expected a JSON array of source items');
    return value;
  }

  private apiBase(repository: string) {
    return 'https://api.github.com/repos' + new URL(repository).pathname;
  }

  private async publicRepository(base: string) {
    const response = await this.api(metadata, base);
    if (response.private) throw new NotFoundException('Choose a public GitHub repository');
    return response;
  }

  private async tree(base: string, treeSha: string): Promise<ListedFile[]> {
    const listing = await this.api(treeResponse, base + '/git/trees/' + treeSha + '?recursive=1', 8 * 1024 * 1024);
    if (listing.truncated) throw new BadGatewayException('GitHub truncated the file listing. Use a smaller source repository.');
    return listing.tree.filter(({ path, mode, type }) =>
      type === 'blob' && ['100644', '100755'].includes(mode) && sourcePath.safeParse(path).success);
  }

  private async api<T>(contract: z.ZodType<T>, url: string, limit = 4 * 1024 * 1024): Promise<T> {
    const bytes = await this.get(url, limit, true);
    try {
      const parsed = contract.safeParse(JSON.parse(bytes.toString('utf8')));
      if (parsed.success) return parsed.data;
    } catch {
      // GitHub returned a response outside the expected JSON contract.
    }
    throw new BadGatewayException('GitHub returned an unreadable repository response');
  }

  private async get(url: string, limit: number, api = false) {
    const headers: Record<string, string> = { 'User-Agent': 'Reed-Question-Import' };
    if (api) {
      headers.Accept = 'application/vnd.github+json';
      headers['X-GitHub-Api-Version'] = '2022-11-28';
      if (this.config.GITHUB_IMPORT_TOKEN) headers.Authorization = 'Bearer ' + this.config.GITHUB_IMPORT_TOKEN;
    }
    try {
      const response = await fetch(url, { headers, redirect: 'error', signal: AbortSignal.timeout(8_000) });
      if (!response.ok) {
        await response.body?.cancel();
        if ([403, 429].includes(response.status)) {
          throw new ServiceUnavailableException('GitHub is rate limiting or denying access. Wait and try again.');
        }
        if (response.status === 404) throw new NotFoundException('GitHub could not find this public repository, commit or file');
        throw new BadGatewayException('GitHub returned HTTP ' + response.status);
      }
      if (Number(response.headers.get('content-length')) > limit) {
        await response.body?.cancel();
        throw new BadGatewayException('GitHub response exceeds the size limit');
      }
      const reader = response.body?.getReader();
      if (!reader) throw new BadGatewayException('GitHub returned an empty response');
      const chunks: Uint8Array[] = [];
      let received = 0;
      try {
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          received += value.length;
          if (received > limit) throw new BadGatewayException('GitHub response exceeds the size limit');
          chunks.push(value);
        }
      } finally {
        await reader.cancel().catch(() => undefined);
      }
      return Buffer.concat(chunks, received);
    } catch (error) {
      if (error instanceof BadGatewayException || error instanceof NotFoundException || error instanceof ServiceUnavailableException) throw error;
      throw new BadGatewayException('GitHub could not be reached within the request limits. Try again.');
    }
  }
}
