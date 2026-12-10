/**
 * Umfrage anlegen — 3-Schritt-Wizard.
 * Steps: 1) Titel, Beschreibung, Ort → 2) Terminvorschläge erfassen → 3) Prüfen & anlegen.
 * Reads: — (alles über den Flow-Hook). Writes: umfragen (status offen), terminvorschlaege (mehrere).
 * Composes: IntentWizardShell, Bound, ListEntries, StepNav, SummaryStep, SuccessStep.
 */
import { useState } from 'react';
import { IntentWizardShell, WizardStep } from '@/components/blocks/IntentWizardShell';
import { Bound } from '@/components/blocks/Bound';
import { ListEntries } from '@/components/blocks/ListEntries';
import { StepNav } from '@/components/blocks/StepNav';
import { SummaryStep } from '@/components/blocks/SummaryStep';
import { SuccessStep } from '@/components/blocks/SuccessStep';
import { useUmfrageAnlegenFlow } from '@/lib/journey/flows/UmfrageAnlegen';
import { tx } from '@/i18n';

export default function UmfrageAnlegenPage() {
  const [step, setStep] = useState(1);
  const flow = useUmfrageAnlegenFlow({
    steps: { titel: 1, beschreibung: 1, ort: 1, beginn: 2, ende: 2 },
  });

  return (
    <IntentWizardShell
      title={tx('Umfrage anlegen')}
      currentStep={step}
      onStepChange={setStep}
      forms={flow.formList}
      draftKey={flow.draftKey}
      intro={{
        description: (
          <div className="space-y-2 text-left">
            <p>{tx('Was kannst du hier tun? Du legst eine Terminumfrage an:')}</p>
            <ul className="list-disc space-y-1 pl-5">
              <li>{tx('Du gibst der Umfrage einen Titel, eine Beschreibung und einen Ort.')}</li>
              <li>{tx('Du fügst mehrere Terminvorschläge mit Beginn und Ende hinzu.')}</li>
              <li>{tx('Beim Speichern ist die Umfrage offen und bekommt ihren Link und QR-Code.')}</li>
              <li>{tx('Danach kannst du sie mit dem Ablauf „Umfrage abschließen“ schließen.')}</li>
            </ul>
          </div>
        ),
        needs: [tx('Titel der Umfrage'), tx('Terminvorschläge mit Beginn und Ende')],
      }}
    >
      <WizardStep label={tx('Umfrage')} description={tx('Worum geht es? Gib Titel, Beschreibung und Ort an.')}>
        <div className="space-y-4">
          <Bound form={flow.forms.umfragen} name="titel" />
          <Bound form={flow.forms.umfragen} name="beschreibung" rows={3} />
          <Bound form={flow.forms.umfragen} name="ort" />
          <StepNav onNext={() => flow.validateStep(1)} nextStepLabel={tx('Termine')} />
        </div>
      </WizardStep>
      <WizardStep label={tx('Termine')} description={tx('Trage alle Terminvorschläge mit Beginn und Ende ein.')}>
        <div className="space-y-4">
          <ListEntries list={flow.lists.terminvorschlaege}>
            <Bound form={flow.forms.terminvorschlaege} name="beginn" />
            <Bound form={flow.forms.terminvorschlaege} name="ende" />
          </ListEntries>
          <StepNav onBack={() => setStep(1)} onNext={() => flow.validateStep(2)} nextStepLabel={tx('Prüfen')} />
        </div>
      </WizardStep>
      <WizardStep label={tx('Prüfen')}>
        {!flow.submit.done && (
          <SummaryStep
            forms={flow.formList}
            submit={flow.submit}
            items={[{ key: 'status', label: tx('Status'), value: tx('Offen') }]}
            whatHappensNext={tx('Die Umfrage ist sofort offen, danach können Teilnehmende abstimmen.')}
          />
        )}
      </WizardStep>
      {flow.submit.result && (
        <SuccessStep
          result={flow.submit.result}
          forms={flow.formList}
          submit={flow.submit}
          whatHappensNext={tx('Wenn alle abgestimmt haben, legst du den finalen Termin fest und schließt die Umfrage.')}
          next={[
            { label: tx('Finalen Termin festlegen'), href: '#/intents/umfrage-abschliessen' },
            { label: tx('Zum Dashboard'), href: '#/' },
          ]}
        />
      )}
    </IntentWizardShell>
  );
}
