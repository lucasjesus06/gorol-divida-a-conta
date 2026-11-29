import { DomainError } from "./domain-error";
import { DEFAULT_REMINDER_POLICY, type ReminderPolicy } from "./charge-reminder";
import { CLOSING_VOTE_DAYS } from "./closing-vote";
import { DISPUTE_WINDOW_DAYS } from "./dispute-window";
import { RECEIPT_CONTEST_DAYS } from "./payment";

export type ParameterGroup = "cobranca" | "encerramento" | "pagamentos" | "roles";
export type ParameterUnit = "horas" | "dias" | "hora do dia" | "vezes" | "por cento" | "opção";

/** A parameter that is a choice: each stored number stands for one option. */
export type ParameterOption = { value: number; label: string };

export type ParameterDefinition = {
  key: string;
  group: ParameterGroup;
  label: string;
  /** What changes for people when the value changes. */
  description: string;
  unit: ParameterUnit;
  default: number;
  min: number;
  max: number;
  /** When set, only these values are accepted, and the screen shows the labels. */
  options?: readonly ParameterOption[];
};

export const parameterGroups: Record<ParameterGroup, string> = {
  cobranca: "Cobrança",
  encerramento: "Encerramento e contestação",
  pagamentos: "Pagamentos",
  roles: "Padrões dos rolês",
};

/**
 * Every rule of the system that the super admin can tune. Only rules that something already reads
 * are listed here. The limits keep a typing mistake from turning off the protection a rule gives.
 */
export const parameterCatalog: readonly ParameterDefinition[] = [
  {
    key: "reminder.min_interval_hours",
    group: "cobranca",
    label: "Intervalo entre lembretes",
    description: "Tempo mínimo entre dois lembretes para a mesma dívida.",
    unit: "horas",
    default: DEFAULT_REMINDER_POLICY.minIntervalHours,
    min: 12,
    max: 168,
  },
  {
    key: "reminder.window_start_hour",
    group: "cobranca",
    label: "Começo do horário de envio",
    description: "Hora (de São Paulo) em que os lembretes podem começar a sair.",
    unit: "hora do dia",
    default: DEFAULT_REMINDER_POLICY.sendWindow.startHour,
    min: 6,
    max: 14,
  },
  {
    key: "reminder.window_end_hour",
    group: "cobranca",
    label: "Fim do horário de envio",
    description: "Hora (de São Paulo) em que os lembretes deixam de sair.",
    unit: "hora do dia",
    default: DEFAULT_REMINDER_POLICY.sendWindow.endHour,
    min: 15,
    max: 23,
  },
  {
    key: "reminder.offer_pause_after",
    group: "cobranca",
    label: "Lembretes antes de poder pausar",
    description: "Quantos lembretes seguidos até a pausa poder ser registrada.",
    unit: "vezes",
    default: DEFAULT_REMINDER_POLICY.offerPauseAfter,
    min: 1,
    max: 10,
  },
  {
    key: "reminder.pause_days",
    group: "cobranca",
    label: "Duração da pausa",
    description: "Por quantos dias os lembretes ficam parados depois de uma pausa.",
    unit: "dias",
    default: DEFAULT_REMINDER_POLICY.pauseDays,
    min: 1,
    max: 14,
  },
  {
    key: "reminder.max_pauses",
    group: "cobranca",
    label: "Máximo de pausas",
    description: "Quantas pausas uma mesma dívida pode ter. Zero desliga as pausas.",
    unit: "vezes",
    default: DEFAULT_REMINDER_POLICY.maxPauses,
    min: 0,
    max: 5,
  },
  {
    key: "closing.vote_days",
    group: "encerramento",
    label: "Prazo da votação de encerramento",
    description: "Dias que quem tem a receber tem para responder; depois, o silêncio vale como aceite.",
    unit: "dias",
    default: CLOSING_VOTE_DAYS,
    min: 1,
    max: 14,
  },
  {
    key: "dispute.window_days",
    group: "encerramento",
    label: "Prazo para contestar depois de encerrado",
    description: "Dias, depois do encerramento, em que se contesta sem reabrir o rolê.",
    unit: "dias",
    default: DISPUTE_WINDOW_DAYS,
    min: 1,
    max: 60,
  },
  {
    key: "receipt.contest_days",
    group: "pagamentos",
    label: "Prazo para contestar um comprovante",
    description: "Dias que quem recebeu tem para dizer que o dinheiro não chegou, depois de um pagamento ser confirmado por comprovante.",
    unit: "dias",
    default: RECEIPT_CONTEST_DAYS,
    min: 1,
    max: 14,
  },
  {
    key: "outing.default_split",
    group: "roles",
    label: "Divisão sugerida",
    description: "Como uma despesa nova chega dividida: por igual entre todos, ou por valores de cada um.",
    unit: "opção",
    default: 0,
    min: 0,
    max: 1,
    options: [
      { value: 0, label: "Por igual" },
      { value: 1, label: "Por valores" },
    ],
  },
  {
    key: "outing.suggested_route",
    group: "roles",
    label: "Rota sugerida",
    description: "Como as contas são fechadas: a rota inteligente, com menos transferências, ou a manual, cada um pagando a quem pagou por ele.",
    unit: "opção",
    default: 0,
    min: 0,
    max: 1,
    options: [
      { value: 0, label: "Inteligente" },
      { value: 1, label: "Manual" },
    ],
  },
  {
    key: "outing.service_fee_percent",
    group: "roles",
    label: "Taxa de serviço sugerida",
    description: "A porcentagem que uma conta de restaurante já sugere como taxa de serviço. Cada conta ainda pode mudar o valor.",
    unit: "por cento",
    default: 0,
    min: 0,
    max: 13,
    options: [
      { value: 0, label: "Sem taxa" },
      { value: 10, label: "10%" },
      { value: 13, label: "13%" },
    ],
  },
];

export type ParameterValues = Record<string, number>;

export function parameterDefinition(key: string): ParameterDefinition {
  const definition = parameterCatalog.find((candidate) => candidate.key === key);
  if (!definition) {
    throw new DomainError("parameter_unknown", "Parâmetro desconhecido.");
  }
  return definition;
}

function isAllowed(definition: ParameterDefinition, value: number): boolean {
  const inRange = Number.isInteger(value) && value >= definition.min && value <= definition.max;
  return inRange && (!definition.options || definition.options.some((option) => option.value === value));
}

/** How a value reads on the screen: the option's label, or the number with its unit. */
export function formatParameterValue(definition: ParameterDefinition, value: number): string {
  const option = definition.options?.find((candidate) => candidate.value === value);
  return option ? option.label : `${value} ${definition.unit}`;
}

/** The value must be a whole number inside the limits of the parameter, and one of its options when it has them. */
export function validateParameterValue(key: string, value: number): number {
  const definition = parameterDefinition(key);
  if (definition.options && !isAllowed(definition, value)) {
    const labels = definition.options.map((option) => option.label);
    throw new DomainError("parameter_not_an_option", `${definition.label}: escolha ${labels.slice(0, -1).join(", ")} ou ${labels.at(-1)}.`);
  }
  if (!Number.isInteger(value)) {
    throw new DomainError("parameter_not_integer", `${definition.label}: informe um número inteiro.`);
  }
  if (value < definition.min || value > definition.max) {
    throw new DomainError(
      "parameter_out_of_range",
      `${definition.label}: o valor precisa ficar entre ${definition.min} e ${definition.max} ${definition.unit}.`,
    );
  }
  return value;
}

/** What is in force: the default of every parameter, replaced by the valid values that were set. */
export function resolveParameters(overrides: ParameterValues): ParameterValues {
  const values: ParameterValues = {};
  for (const definition of parameterCatalog) {
    const set = overrides[definition.key];
    values[definition.key] = set !== undefined && isAllowed(definition, set) ? set : definition.default;
  }
  return values;
}

export function reminderPolicyFrom(values: ParameterValues): ReminderPolicy {
  return {
    minIntervalHours: values["reminder.min_interval_hours"] as number,
    sendWindow: { startHour: values["reminder.window_start_hour"] as number, endHour: values["reminder.window_end_hour"] as number },
    offerPauseAfter: values["reminder.offer_pause_after"] as number,
    pauseDays: values["reminder.pause_days"] as number,
    maxPauses: values["reminder.max_pauses"] as number,
  };
}
