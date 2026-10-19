export interface HeadcountRawInput {
  id?: string;
  colaborador: string;
  previsto: number;
  presente: number;
  absenteismo: number;
}

/**
 * Definição de um turno operacional. `code` é o identificador estável: ele não
 * muda quando o usuário edita o horário, então continua sendo a chave usada para
 * vincular o quadro de efetivo. Já o rótulo exibido é derivado de
 * `label` + horário e pode mudar a cada edição.
 */
export interface ShiftDefinition {
  code: string;
  label: string;
  /** Horário de início no formato 24h "HH:MM". */
  startTime: string;
  /** Horário de término no formato 24h "HH:MM". Pode ser menor que `startTime` quando o turno vira a noite. */
  endTime: string;
}

/** Turno usado como fallback quando o banco ainda não devolveu a escala. */
export const FALLBACK_SHIFT_CODE = "turno-1";

export const MINUTES_PER_DAY = 24 * 60;

const SHIFT_TIME_PATTERN = /^([01]\d|2[0-3]):([0-5]\d)$/;

/** Rótulo exibido no seletor de turno, ex.: "Turno 1 (06:00 - 14:20)". */
export function formatShiftLabel(shift: Pick<ShiftDefinition, "label" | "startTime" | "endTime">) {
  return `${shift.label} (${shift.startTime} - ${shift.endTime})`;
}

export function isValidShiftTime(value: string) {
  return SHIFT_TIME_PATTERN.test(value);
}

/** Converte "HH:MM" em minutos desde a meia-noite. Retorna NaN para entrada inválida. */
export function parseShiftTime(value: string) {
  if (!isValidShiftTime(value)) return Number.NaN;
  const [hours, minutes] = value.split(":").map(Number);
  return hours * 60 + minutes;
}

export function formatShiftTime(minutesSinceMidnight: number) {
  const normalized = ((Math.round(minutesSinceMidnight) % MINUTES_PER_DAY) + MINUTES_PER_DAY) % MINUTES_PER_DAY;
  const hours = Math.floor(normalized / 60);
  const minutes = normalized % 60;
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
}

/**
 * Duração do turno em minutos. Quando `endTime` é menor que `startTime` o turno
 * atravessa a meia-noite, então a duração ganha as 24h do dia.
 */
export function shiftDurationMinutes(shift: Pick<ShiftDefinition, "startTime" | "endTime">) {
  const start = parseShiftTime(shift.startTime);
  const end = parseShiftTime(shift.endTime);
  if (Number.isNaN(start) || Number.isNaN(end)) return Number.NaN;
  const delta = end - start;
  return delta > 0 ? delta : delta + MINUTES_PER_DAY;
}

export type ShiftValidationResult = { ok: true } | { ok: false; errors: string[] };

/**
 * Valida a escala completa: formato dos horários e ausência de sobreposição.
 *
 * A sobreposição é medida minuto a minuto num dia de 1440 minutos, o que trata
 * corretamente turnos que cruzam a meia-noite e considera o horário de término
 * como exclusivo — dois turnos encostados (14:20 → 22:40 e 22:40 → 06:00) não conflitam.
 */
export function validateShiftSchedule(shifts: readonly Pick<ShiftDefinition, "label" | "startTime" | "endTime">[]): ShiftValidationResult {
  const errors: string[] = [];
  const wellFormed: Array<Pick<ShiftDefinition, "label" | "startTime" | "endTime">> = [];

  for (const shift of shifts) {
    if (!isValidShiftTime(shift.startTime)) {
      errors.push(`${shift.label}: horário de início inválido ("${shift.startTime}"). Use o formato HH:MM.`);
    } else if (!isValidShiftTime(shift.endTime)) {
      errors.push(`${shift.label}: horário de término inválido ("${shift.endTime}"). Use o formato HH:MM.`);
    } else if (shift.startTime === shift.endTime) {
      errors.push(`${shift.label}: início e término não podem ser iguais.`);
    } else {
      wellFormed.push(shift);
    }
  }

  if (!errors.length) {
    // minute of the day -> label of the shift currently covering it
    const claimedBy = new Map<number, string>();
    const conflicts = new Map<string, { with: string; at: number }>();

    for (const shift of wellFormed) {
      const start = parseShiftTime(shift.startTime);
      const duration = shiftDurationMinutes(shift);
      for (let offset = 0; offset < duration; offset += 1) {
        const minute = (start + offset) % MINUTES_PER_DAY;
        const owner = claimedBy.get(minute);
        if (owner === undefined) {
          claimedBy.set(minute, shift.label);
        } else if (owner !== shift.label) {
          if (!conflicts.has(shift.label)) conflicts.set(shift.label, { with: owner, at: minute });
          if (!conflicts.has(owner)) conflicts.set(owner, { with: shift.label, at: minute });
        }
      }
    }

    conflicts.forEach(({ with: other, at }, label) => {
      errors.push(`${label} sobrepõe ${other} a partir das ${formatShiftTime(at)}.`);
    });
  }

  return errors.length ? { ok: false, errors } : { ok: true };
}

export interface HeadcountRow {
  colaborador: string;
  previsto: number;
  presente: number;
  absenteismo: number;
  porcentagemPresenca: number;
}

/**
 * Processa linhas brutas de colaboradores e calcula métricas de presença / absenteísmo,
 * gerando a linha de Total Geral consolidada.
 */
export const calcularMetricasDashboard = (dadosBrutos: HeadcountRawInput[]): HeadcountRow[] => {
  let totalPrevisto = 0;
  let totalPresente = 0;
  let totalAbsenteismo = 0;

  // 1. Processa cada linha de colaborador aplicando a lógica corrigida
  const tabelaProcessada: HeadcountRow[] = dadosBrutos.map((row) => {
    const previsto = Number(row.previsto) || 0;
    const presente = Number(row.presente) || 0;
    const absenteismo = Number(row.absenteismo) || 0;

    totalPrevisto += previsto;
    totalPresente += presente;
    totalAbsenteismo += absenteismo;

    // Regra Corrigida: Evita divisão por zero e unifica TL e Selecionador em 100%
    let percentual = 0;
    if (previsto === 0) {
      percentual = 1.0; // 100% se não havia planejamento
    } else {
      percentual = presente / previsto;
    }

    return {
      colaborador: row.colaborador,
      previsto,
      presente,
      absenteismo,
      porcentagemPresenca: percentual,
    };
  });

  // 2. Calcula a linha de Total Geral
  const totalPercentual = totalPrevisto === 0 ? 1.0 : totalPresente / totalPrevisto;

  tabelaProcessada.push({
    colaborador: "Total",
    previsto: totalPrevisto,
    presente: totalPresente,
    absenteismo: totalAbsenteismo,
    porcentagemPresenca: totalPercentual,
  });

  return tabelaProcessada;
};

/**
 * Escala padrão do armazém. Os horários aqui são apenas a semente inicial: a
 * fonte da verdade passa a ser a tabela `shifts`, e esta lista é usada como
 * fallback quando o banco ainda não tem a escala cadastrada.
 */
export const defaultShifts: ShiftDefinition[] = [
  { code: "turno-1", label: "Turno 1", startTime: "06:00", endTime: "14:20" },
  { code: "turno-2", label: "Turno 2", startTime: "14:20", endTime: "22:40" },
  { code: "turno-3", label: "Turno 3", startTime: "22:40", endTime: "06:00" },
];

/**
 * Quadro de efetivo por turno, indexado pelo `code` do turno (e não pelo rótulo)
 * para que a edição dos horários não desvinculare os dados do turno.
 */
export const defaultHeadcountData: Record<string, HeadcountRawInput[]> = {
  "turno-1": [
    { id: "tl", colaborador: "Team Leader (TL)", previsto: 1, presente: 1, absenteismo: 0 },
    { id: "selecionador", colaborador: "Selecionadores (Pickers)", previsto: 6, presente: 5, absenteismo: 1 },
    { id: "conferente", colaborador: "Conferentes de Inventário", previsto: 4, presente: 4, absenteismo: 0 },
    { id: "auditor", colaborador: "Auditores de Qualidade", previsto: 2, presente: 2, absenteismo: 0 },
    { id: "empilhadeira", colaborador: "Operadores de Empilhadeira", previsto: 2, presente: 1, absenteismo: 1 },
  ],
  "turno-2": [
    { id: "tl", colaborador: "Team Leader (TL)", previsto: 1, presente: 1, absenteismo: 0 },
    { id: "selecionador", colaborador: "Selecionadores (Pickers)", previsto: 8, presente: 7, absenteismo: 1 },
    { id: "conferente", colaborador: "Conferentes de Inventário", previsto: 5, presente: 5, absenteismo: 0 },
    { id: "auditor", colaborador: "Auditores de Qualidade", previsto: 2, presente: 1, absenteismo: 1 },
    { id: "empilhadeira", colaborador: "Operadores de Empilhadeira", previsto: 3, presente: 3, absenteismo: 0 },
  ],
  "turno-3": [
    { id: "tl", colaborador: "Team Leader (TL)", previsto: 1, presente: 1, absenteismo: 0 },
    { id: "selecionador", colaborador: "Selecionadores (Pickers)", previsto: 4, presente: 4, absenteismo: 0 },
    { id: "conferente", colaborador: "Conferentes de Inventário", previsto: 3, presente: 2, absenteismo: 1 },
    { id: "auditor", colaborador: "Auditores de Qualidade", previsto: 1, presente: 1, absenteismo: 0 },
    { id: "empilhadeira", colaborador: "Operadores de Empilhadeira", previsto: 2, presente: 2, absenteismo: 0 },
  ],
};
