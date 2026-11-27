/**
 * Internacionalização. Regra do projeto: nenhum texto visível fica fixo no código;
 * tudo passa por `t("chave")`, com as traduções em src/locales/*.json.
 */
import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import ptBR from "@/locales/pt-BR.json";
import en from "@/locales/en.json";
import type { Locale } from "./model";

export const LOCALES: Locale[] = ["pt-BR", "en"];

void i18n.use(initReactI18next).init({
  resources: { "pt-BR": { translation: ptBR }, en: { translation: en } },
  lng: "pt-BR",
  fallbackLng: "en",
  interpolation: { escapeValue: false }, // o React já escapa
});

export function setLocale(l: Locale) {
  if (i18n.language !== l) void i18n.changeLanguage(l);
  document.documentElement.lang = l;
}

export default i18n;
