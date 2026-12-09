"use client";

import { useFormStatus } from "react-dom";
import { Button, type ButtonProps } from "@/components";
import { isClickedButton } from "@/lib/admin/pending";

export function PendingButton({ children, pendingLabel = "処理しています…", ...props }: ButtonProps & { pendingLabel?: string }) {
  const { pending, data } = useFormStatus();
  const clicked = isClickedButton(pending, data, props.name, props.value);
  return (
    <Button {...props} type="submit" loading={clicked} disabled={pending || props.disabled}>
      {clicked ? pendingLabel : children}
    </Button>
  );
}
