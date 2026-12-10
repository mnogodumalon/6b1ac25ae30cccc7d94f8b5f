import type { Antworten, Teilnahmen, Terminvorschlaege, Umfragen } from './app';

export type EnrichedUmfragen = Umfragen & {
  finaler_terminName: string;
};

export type EnrichedTerminvorschlaege = Terminvorschlaege & {
  umfrageName: string;
};

export type EnrichedTeilnahmen = Teilnahmen & {
  umfrageName: string;
};

export type EnrichedAntworten = Antworten & {
  teilnahmeName: string;
  terminName: string;
};
