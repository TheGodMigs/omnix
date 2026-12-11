import { FormMessage } from '@/components/ui/form-message';

export function ToolError({ message }: { message: string | null }) {
  return message ? <FormMessage tone="error">{message}</FormMessage> : null;
}
