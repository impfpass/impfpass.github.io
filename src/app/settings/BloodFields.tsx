import { ChoiceGroup } from "@/components/ChoiceGroup";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  BLOOD_GROUPS,
  RHESUS_VALUES,
  type BloodGroup,
  type Rhesus,
} from "@/core/model";
import { T } from "@/texts";

const B = T.settings.blood;
const GROUP_OPTIONS = BLOOD_GROUPS.map((g) => ({
  value: g,
  label: B.groups[g],
}));
const RHESUS_OPTIONS = RHESUS_VALUES.map((r) => ({ value: r, label: B[r] }));
/** Rhesusformeln im Pass sind kurz, etwa „CcD.ee“. */
const FORMULA_MAX = 20;

/** Blutgruppe, Rhesusfaktor und Rhesusformel im Profil; ein zweiter Tipp hebt die Auswahl auf. */
export function BloodFields(props: {
  idPrefix: string;
  group: BloodGroup | undefined;
  rhesus: Rhesus | undefined;
  formula: string;
  onGroup(v: BloodGroup | undefined): void;
  onRhesus(v: Rhesus | undefined): void;
  onFormula(v: string): void;
}) {
  const { idPrefix } = props;
  const groupId = `${idPrefix}-blood-group`;
  const rhesusId = `${idPrefix}-rhesus`;
  const formulaId = `${idPrefix}-rhesus-formula`;
  const clearId = `${idPrefix}-blood-clear`;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <p id={`${groupId}-label`} className="font-medium">
          {B.group}
        </p>
        <ChoiceGroup
          clearable
          aria-labelledby={`${groupId}-label`}
          aria-describedby={clearId}
          options={GROUP_OPTIONS}
          value={props.group}
          onChange={props.onGroup}
        />
      </div>
      <div className="flex flex-col gap-2">
        <p id={`${rhesusId}-label`} className="font-medium">
          {B.rhesus}
        </p>
        <ChoiceGroup
          clearable
          aria-labelledby={`${rhesusId}-label`}
          aria-describedby={clearId}
          options={RHESUS_OPTIONS}
          value={props.rhesus}
          onChange={props.onRhesus}
        />
      </div>
      <p id={clearId} className="text-muted-foreground">
        {B.clearHint}
      </p>
      <div className="flex flex-col gap-2">
        <Label htmlFor={formulaId}>{B.formula}</Label>
        <Input
          id={formulaId}
          value={props.formula}
          onChange={(e) => props.onFormula(e.target.value)}
          maxLength={FORMULA_MAX}
          autoCapitalize="off"
          autoCorrect="off"
          autoComplete="off"
          spellCheck={false}
          aria-describedby={`${formulaId}-help`}
        />
        <p id={`${formulaId}-help`} className="text-muted-foreground">
          {B.formulaHelp}
        </p>
      </div>
      <p className="text-muted-foreground">{B.hint}</p>
    </div>
  );
}
