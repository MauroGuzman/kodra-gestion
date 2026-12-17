/** Mensajes de validación de zod en español (RF-GEN-01 / RF-API-09). */
import { z, ZodIssueCode } from "zod";

const mapa: z.ZodErrorMap = (issue, ctx) => {
  switch (issue.code) {
    case ZodIssueCode.invalid_type:
      if (issue.received === "undefined" || issue.received === "null") return { message: "Campo obligatorio" };
      return { message: `Tipo inválido: se esperaba ${issue.expected}` };
    case ZodIssueCode.invalid_enum_value:
      return { message: `Valor inválido. Opciones: ${issue.options.join(", ")}` };
    case ZodIssueCode.unrecognized_keys:
      return { message: `Campos no admitidos: ${issue.keys.join(", ")}` };
    case ZodIssueCode.invalid_literal:
      return { message: `Valor inválido: se esperaba ${JSON.stringify(issue.expected)}` };
    case ZodIssueCode.invalid_union:
      return { message: "Valor inválido" };
    case ZodIssueCode.too_small:
      return { message: issue.type === "string" ? (Number(issue.minimum) <= 1 ? "Campo obligatorio" : `Mínimo ${issue.minimum} caracteres`) : `Debe ser mayor o igual a ${issue.minimum}` };
    case ZodIssueCode.too_big:
      return { message: issue.type === "string" ? `Máximo ${issue.maximum} caracteres` : `Debe ser menor o igual a ${issue.maximum}` };
    case ZodIssueCode.invalid_string:
      return { message: issue.validation === "email" ? "Email inválido" : issue.validation === "url" ? "URL inválida" : "Formato inválido" };
    default:
      return { message: ctx.defaultError };
  }
};

z.setErrorMap(mapa);
export {};
