import type { ButtonHTMLAttributes } from "react";

type Variant = "primary" | "quiet" | "danger";

export function Button({ variant = "quiet", type = "button", ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  return <button type={type} data-variant={variant} className="studio-button" {...props} />;
}
