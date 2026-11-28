import { inputClass } from "@/components/ui/field-styles";

const typeOptions = [
  { value: "cpf", label: "CPF" },
  { value: "cnpj", label: "CNPJ" },
  { value: "phone", label: "Celular" },
  { value: "email", label: "E-mail" },
  { value: "random", label: "Chave aleatória" },
] as const;

export const PIX_EXPLANATION =
  "É para esta chave que seus amigos pagam o que devem a você. Só quem te deve vê, e só na hora de pagar. Você pode trocá-la ou adicionar outras em Configurações, e escolher qual delas usar.";

/** The type of the key (a list) and the key itself, with the reason to ask for it: shared by the sign-up and the settings. */
export function PixFields({ describedBy }: { describedBy?: string }) {
  return (
    <>
      <label className="flex flex-col gap-2 text-sm font-medium">
        Tipo da chave Pix
        <select name="type" required defaultValue="" className={inputClass}>
          <option value="" disabled>
            Escolha o tipo
          </option>
          {typeOptions.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </label>
      <label className="flex flex-col gap-2 text-sm font-medium">
        Chave Pix
        <input name="value" required maxLength={80} autoComplete="off" className={inputClass} aria-describedby={describedBy} />
      </label>
    </>
  );
}
