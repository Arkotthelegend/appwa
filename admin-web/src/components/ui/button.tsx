import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import { clsx } from 'clsx';
import type { ComponentProps } from 'react';
import { twMerge } from 'tailwind-merge';

const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 rounded-xl text-sm font-medium transition-colors duration-100 disabled:pointer-events-none disabled:opacity-50 select-none cursor-pointer',
  {
    variants: {
      variant: {
        default:
          'bg-gold text-on-gold hover:bg-gold-pressed active:bg-gold-pressed',
        outline:
          'border border-slate-200/90 bg-card text-slate-700 hover:bg-slate-50 hover:text-slate-900 hover:border-slate-300',
        ghost:
          'text-slate-600 hover:text-slate-900 hover:bg-slate-100/80 active:bg-slate-200/70',
        secondary:
          'bg-slate-100 text-slate-800 hover:bg-slate-200/80 active:bg-slate-300/80',
        destructive:
          'bg-rose-50 text-rose-700 border border-rose-200 hover:border-rose-700',
        subtle:
          'bg-blue-50 text-blue-700 hover:bg-blue-100/80 active:bg-blue-200/80',
      },
      size: {
        default: 'min-h-10 px-4 py-2',
        sm: 'min-h-8 px-3 py-1.5 text-xs rounded-md',
        lg: 'min-h-11 px-5 py-2.5 text-base',
        icon: 'h-9 w-9 p-0 rounded-lg',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  },
);

export interface ButtonProps
  extends ComponentProps<'button'>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

export function Button({ className, variant, size, asChild = false, type, ...props }: ButtonProps) {
  const Component = asChild ? Slot : 'button';
  return (
    <Component
      type={asChild ? undefined : type ?? 'button'}
      className={twMerge(clsx(buttonVariants({ variant, size }), className))}
      {...props}
    />
  );
}
