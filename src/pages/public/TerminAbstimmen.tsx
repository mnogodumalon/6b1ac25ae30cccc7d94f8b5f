import { useEffect, useRef, useState } from 'react';
import { PublicShell, PublicCard } from '@/components/PublicShell';
import { Button } from '@/components/ui/button';
import { Bound } from '@/components/blocks/Bound';
import { LoadProblem } from '@/components/blocks/LoadProblem';
import { SuccessCard } from '@/components/blocks/SuccessStep';
import { fieldDate, fieldLookup, fieldRef, fieldText, optionsOf, refersTo, topOne, type PlanContext } from '@/lib/journey';
import { useTerminAbstimmenPage } from '@/lib/journey/pages/TerminAbstimmen';
import { tx } from '@/i18n';

interface QueueItem { terminId: string; key: string; label: string }

const norm = (s: string) => s.trim().toLowerCase();

const toneOf = (key: string | undefined) =>
  key === 'ja' ? 'text-emerald-700' : key === 'vielleicht' ? 'text-amber-700' : key === 'nein' ? 'text-red-700' : 'text-muted-foreground';

export default function TerminAbstimmen() {
  const namesRef = useRef({ vorname: '', nachname: '', umfrage: null as string | null });
  const check = async (ctx: PlanContext) => {
    // a resend after a half-finished send must not refuse its own record
    if (ctx.done.teilnahmen) return null;
    const rows = await ctx.port.list('teilnahmen');
    const n = namesRef.current;
    const same = rows.some(r =>
      (!n.umfrage || refersTo(r, 'umfrage', n.umfrage)) &&
      norm(fieldText(r, 'vorname')) === norm(n.vorname) && norm(fieldText(r, 'nachname')) === norm(n.nachname));
    return same ? tx('Diese Zeile wurde schon gespeichert.') : null;
  };
  const page = useTerminAbstimmenPage({ check });

  const [choices, setChoices] = useState<Record<string, string>>({});
  const [queue, setQueue] = useState<QueueItem[]>([]);
  const [running, setRunning] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const teilnahmeForm = page.forms.teilnahmen;
  namesRef.current = {
    vorname: String(teilnahmeForm.get('vorname') ?? ''),
    nachname: String(teilnahmeForm.get('nachname') ?? ''),
    umfrage: page.linkedId,
  };

  const umfrage = page.lists.umfragen.records.find(r => r.id === page.linkedId) ?? page.lists.umfragen.records[0] ?? null;
  const umfrageId = umfrage?.id ?? page.linkedId;
  const termine = page.lists.terminvorschlaege.records
    .filter(t => !umfrageId || refersTo(t, 'umfrage', umfrageId))
    .slice()
    .sort((a, b) => (fieldDate(a, 'beginn') ?? '').localeCompare(fieldDate(b, 'beginn') ?? ''));
  const teilnahmen = page.lists.teilnahmen.records
    .filter(t => !umfrageId || refersTo(t, 'umfrage', umfrageId))
    .slice()
    .sort((a, b) => (a.createdAt ?? '').localeCompare(b.createdAt ?? ''));
  const terminIds = new Set(termine.map(t => t.id));
  const teilnahmeIds = new Set(teilnahmen.map(t => t.id));
  const antworten = page.lists.antworten.records.filter(a => {
    const t = fieldRef(a, 'termin');
    const p = fieldRef(a, 'teilnahme');
    return !!t && terminIds.has(t) && !!p && teilnahmeIds.has(p);
  });

  const yesOf = (terminId: string) => antworten.filter(a => fieldRef(a, 'termin') === terminId && fieldLookup(a, 'auswahl')?.key === 'ja').length;
  const maybeOf = (terminId: string) => antworten.filter(a => fieldRef(a, 'termin') === terminId && fieldLookup(a, 'auswahl')?.key === 'vielleicht').length;
  const top = topOne(termine, [t => yesOf(t.id)], t => fieldDate(t, 'beginn'));
  const topId = top && yesOf(top.id) > 0 ? top.id : null;

  const closed = fieldLookup(umfrage ?? { id: '', fields: {}, createdAt: null }, 'status')?.key === 'geschlossen';
  const finalId = umfrage ? fieldRef(umfrage, 'finaler_termin') : null;
  const finalTermin = finalId ? termine.find(t => t.id === finalId) ?? null : null;

  const editor = page.items?.form ?? null;
  const choiceOptions = optionsOf('antworten', 'auswahl');

  // The row is stored as one answer record per Termin: the editor form takes them one after the other.
  useEffect(() => {
    if (!running || !page.items || !editor) return;
    if (queue.length === 0) {
      setRunning(false);
      void page.send().then(ok => { if (!ok) setNotice(tx('Das Speichern hat nicht geklappt. Bitte versuche es noch einmal.')); });
      return;
    }
    const head = queue[0];
    if (editor.get('termin') === head.terminId && editor.get('auswahl') === head.key) {
      page.items.add();
      setQueue(q => q.slice(1));
      return;
    }
    const set = editor.set as unknown as (k: string, v: unknown, label?: string) => void;
    set('termin', head.terminId, head.label);
    set('auswahl', head.key);
  });

  useEffect(() => {
    if (page.state === 'sent') {
      void page.lists.teilnahmen.reload();
      void page.lists.antworten.reload();
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page.state]);

  if (page.state === 'loading') return <PublicShell loading />;
  if (page.state === 'unavailable') return <PublicShell unavailable />;
  if (page.state === 'missing-link') {
    return (
      <PublicShell title={page.title || tx('Termin abstimmen')} wide>
        <p className="p-6 text-muted-foreground">{tx('Dieser Link ist unvollständig. Bitte öffne den Link oder QR-Code deiner Umfrage noch einmal.')}</p>
      </PublicShell>
    );
  }

  const loadFailed = [page.lists.umfragen, page.lists.terminvorschlaege, page.lists.teilnahmen, page.lists.antworten].find(l => !l.loaded && l.error);
  if (loadFailed) {
    return (
      <PublicShell title={page.title || tx('Termin abstimmen')} wide>
        <LoadProblem onRetry={loadFailed.reload} />
      </PublicShell>
    );
  }
  if (!page.lists.umfragen.loaded || !page.lists.terminvorschlaege.loaded) return <PublicShell loading />;
  if (!umfrage) {
    return (
      <PublicShell title={page.title || tx('Termin abstimmen')} wide>
        <p className="p-6 text-muted-foreground">{tx('Dieser Link passt zu keiner Umfrage. Scanne bitte den QR-Code noch einmal.')}</p>
      </PublicShell>
    );
  }

  const canVote = !closed && page.state === 'open';
  const busy = running || page.submit.submitting;

  const onSend = async () => {
    setNotice(null);
    const namesOk = teilnahmeForm.validate();
    if (!namesOk) return;
    if (termine.some(t => !choices[t.id])) {
      setNotice(tx('Bitte beantworte jeden Termin mit Ja, Vielleicht oder Nein.'));
      return;
    }
    page.items?.entries.forEach(e => page.items?.remove(e.id));
    setQueue(termine.map(t => ({
      terminId: t.id,
      key: choices[t.id],
      label: fieldText(t, 'beginn'),
    })));
    setRunning(true);
  };

  const again = () => {
    setChoices({});
    setQueue([]);
    setNotice(null);
    page.another();
  };

  const facts = [
    ...(fieldText(umfrage, 'ort') ? [{ key: 'ort', label: tx('Ort'), text: fieldText(umfrage, 'ort') }] : []),
  ];

  const errorText = page.submit.error?.message ?? null;

  return (
    <PublicShell title={fieldText(umfrage, 'titel') || page.title} description={fieldText(umfrage, 'beschreibung') || undefined} facts={facts} wide>
      <div className="space-y-5">
        {closed ? (
          <div className="rounded-2xl bg-accent p-4" data-poll-closed="">
            <p className="text-sm font-semibold text-accent-foreground">{tx('Die Umfrage ist geschlossen')}</p>
            <p className="mt-1 text-lg font-semibold">
              {finalTermin
                ? tx`Finaler Termin: ${fieldText(finalTermin, 'beginn')}`
                : tx('Der finale Termin steht noch nicht fest.')}
            </p>
          </div>
        ) : null}

        {page.state === 'sent' ? (
          <SuccessCard
            heading={tx('Danke, deine Antworten sind gespeichert')}
            actions={<Button type="button" variant="outline" className="min-h-11" data-journey-again="" onClick={again}>{tx('Weitere Person eintragen')}</Button>}
          />
        ) : null}

        {termine.length === 0 ? (
          <p className="text-muted-foreground">{tx('Für diese Umfrage gibt es noch keine Termine.')}</p>
        ) : (
          <div className="overflow-x-auto rounded-2xl border border-border">
            <table className="w-full min-w-max border-collapse text-sm">
              <thead>
                <tr className="bg-muted/50 align-bottom">
                  <th scope="col" className="min-w-40 px-3 py-3 text-left font-medium text-muted-foreground">{tx('Termine')}</th>
                  {termine.map(t => (
                    <th key={t.id} scope="col" className={`min-w-32 px-3 py-3 text-left font-semibold ${t.id === topId ? 'bg-primary/10' : ''}`}>
                      <span className="block">{fieldText(t, 'beginn')}</span>
                      <span className="block text-xs font-normal text-muted-foreground">{tx`bis ${fieldText(t, 'ende')}`}</span>
                      {t.id === topId ? <span className="mt-1 inline-block rounded-full bg-primary px-2 py-0.5 text-xs font-medium text-primary-foreground">{tx('Meiste Ja')}</span> : null}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {teilnahmen.map(p => (
                  <tr key={p.id} className="border-t border-border">
                    <th scope="row" className="px-3 py-3 text-left font-medium">{`${fieldText(p, 'vorname')} ${fieldText(p, 'nachname')}`.trim()}</th>
                    {termine.map(t => {
                      const a = antworten.find(x => fieldRef(x, 'teilnahme') === p.id && fieldRef(x, 'termin') === t.id);
                      const l = a ? fieldLookup(a, 'auswahl') : null;
                      return (
                        <td key={t.id} className={`px-3 py-3 font-medium ${t.id === topId ? 'bg-primary/5' : ''} ${toneOf(l?.key)}`}>{l?.label ?? '—'}</td>
                      );
                    })}
                  </tr>
                ))}
                {canVote ? (
                  <tr className="border-t-2 border-border bg-muted/30 align-top">
                    <td className="space-y-3 px-3 py-3">
                      <Bound form={teilnahmeForm} name="vorname" />
                      <Bound form={teilnahmeForm} name="nachname" />
                    </td>
                    {termine.map(t => (
                      <td key={t.id} className="px-3 py-3">
                        <div role="radiogroup" aria-label={fieldText(t, 'beginn')} className="flex flex-col gap-2">
                          {choiceOptions.map(o => {
                            const on = choices[t.id] === o.key;
                            return (
                              <button
                                key={o.key}
                                type="button"
                                role="radio"
                                aria-checked={on}
                                disabled={busy}
                                onClick={() => setChoices(c => ({ ...c, [t.id]: o.key }))}
                                className={`min-h-11 rounded-xl border px-3 text-sm font-medium ${on ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-card hover:bg-muted'}`}
                              >
                                {o.label}
                              </button>
                            );
                          })}
                        </div>
                      </td>
                    ))}
                  </tr>
                ) : null}
              </tbody>
              <tfoot>
                <tr className="border-t border-border bg-muted/50">
                  <th scope="row" className="px-3 py-3 text-left font-medium text-muted-foreground">{tx('Zusammen')}</th>
                  {termine.map(t => (
                    <td key={t.id} className={`px-3 py-3 ${t.id === topId ? 'bg-primary/10 font-semibold' : ''}`}>
                      <span className="block">{tx`${yesOf(t.id)} Ja`}</span>
                      <span className="block text-muted-foreground">{tx`${maybeOf(t.id)} Vielleicht`}</span>
                    </td>
                  ))}
                </tr>
              </tfoot>
            </table>
          </div>
        )}

        {canVote && termine.length > 0 ? (
          <div className="space-y-2">
            {notice ? <p role="alert" className="text-sm text-destructive">{notice}</p> : null}
            {errorText ? <p role="alert" className="text-sm text-destructive">{errorText}</p> : null}
            {page.submit.offline ? <p className="text-sm text-muted-foreground">{tx('Keine Verbindung — deine Eingaben sind gesichert.')}</p> : null}
            <Button type="button" className="min-h-11 w-full sm:w-auto" disabled={busy} onClick={() => void onSend()}>
              {busy ? tx('Wird gespeichert …') : tx('Speichern')}
            </Button>
          </div>
        ) : null}
      </div>
    </PublicShell>
  );
}
