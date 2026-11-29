import { Input } from "@/shared/ui/input";
import { MAX_AMOUNT } from "@/shared/lib/money";
export function Field({
  name,
  id = name,
  label,
  type = "text",
  value,
  ...props
}: {
  name: string;
  label: string;
  type?: string;
  value?: string | number;
} & Omit<React.ComponentProps<"input">, "value">) {
  return (
    <div>
      <label htmlFor={id}>{label}</label>
      <Input
        id={id}
        name={name}
        type={type}
        defaultValue={value}
        {...props}
      />
    </div>
  );
}
export function MoneyField({
  name,
  label,
  value = "0",
}: {
  name: string;
  label: string;
  value?: string | number;
}) {
  return (
    <Field
      name={name}
      label={label}
      type="number"
      min="0"
      max={MAX_AMOUNT}
      step="0.01"
      value={value}
      required
    />
  );
}
