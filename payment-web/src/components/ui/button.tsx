import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import { clsx } from 'clsx';
import type { ComponentProps } from 'react';
import { twMerge } from 'tailwind-merge';

// shadcn/ui Button recipe with the project’s semantic color tokens.
const buttonVariants = cva(
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-md px-4 py-2 font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:pointer-events-none disabled:opacity-50',
  { variants: { variant: {
    default: 'bg-primary text-white hover:bg-primary/90',
    outline: 'border border-line bg-white text-ink hover:bg-paper',
    ghost: 'text-primary hover:bg-paper',
  } }, defaultVariants: { variant: 'default' } },
);

export function Button({ className, variant, asChild = false, type, ...props }:
  ComponentProps<'button'> & VariantProps<typeof buttonVariants> & { asChild?: boolean }) {
  const Component = asChild ? Slot : 'button';
  return <Component type={asChild ? undefined : type ?? 'button'} className={twMerge(clsx(buttonVariants({ variant }), className))} {...props} />;
}
