import { inputClass } from "@/components/ui/field-styles";
import "./PixFields.css";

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
      <fieldset className="flex flex-col gap-2 text-sm font-medium">
        <legend className="mb-2">Tipo da chave Pix</legend>
        <div className="pix-types">
          {typeOptions.map((option) => (
            <label key={option.value} className="pix-type motion-press">
              <input type="radio" name="type" value={option.value} required />
              <span>{option.label}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <label className="flex flex-col gap-2 text-sm font-medium">
        Chave Pix
        <input name="value" required maxLength={80} autoComplete="off" className={inputClass} aria-describedby={describedBy} />
      </label>
    </>
  );
}
