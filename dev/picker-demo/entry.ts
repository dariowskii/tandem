import '@/lib/i18n/all';
import { SelectorPicker } from '@/entrypoints/linkedin.content/picker/overlay';

const start = () => {
  const picker = new SelectorPicker((saved) => console.log('picker chiuso, salvato:', saved));
  // Accesso allo stato interno solo per il debug della demo.
  (window as unknown as { __picker: SelectorPicker }).__picker = picker;
  picker.open();
};
(window as unknown as { startPicker: () => void }).startPicker = start;
start();
