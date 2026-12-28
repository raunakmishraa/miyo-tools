import { destinationTypes } from '../../contracts/index.ts';

export function DestinationType({
  value,
  onSelect,
  inputId,
  contacts = false,
}: {
  value: string;
  onSelect: (prefix: string) => void;
  inputId: string;
  contacts?: boolean;
}) {
  const choices = destinationTypes.filter(
    ([, prefix]) => contacts || !prefix || prefix.startsWith('https://'),
  );
  const current = choices.find(([, prefix]) => prefix && value.startsWith(prefix))?.[1] ?? '';
  return (
    <div className="mb-4">
      <label htmlFor={inputId + '-type'} className="block text-sm font-medium mb-1.5">
        Destination type
      </label>
      <select
        className="miyo-input"
        id={inputId + '-type'}
        value={current}
        onChange={(event) => {
          onSelect(event.target.value);
          requestAnimationFrame(() => {
            const input = document.getElementById(inputId) as HTMLInputElement | null;
            input?.focus();
            if (input?.type === 'text')
              input.setSelectionRange(input.value.length, input.value.length);
          });
        }}
      >
        {choices.map(([name, prefix]) => (
          <option key={name} value={prefix}>
            {name}
          </option>
        ))}
      </select>
      {current === 'https://wa.me/' && (
        <p className="mt-1 text-sm">Include the country code, using digits only.</p>
      )}
    </div>
  );
}
