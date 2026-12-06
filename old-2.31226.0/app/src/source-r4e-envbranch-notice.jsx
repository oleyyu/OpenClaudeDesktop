// Native 0.1 missing-branch warning formatter (zero 0.2 generated slice imports).
import { t } from '../electron/i18n/index.mjs';
import { branchMissingValues } from './branch-picker-model.mjs';

export function branchMissingNotice({ branch, fallback, savedBranch }) {
  const { values, uniqueKey } = branchMissingValues({ branch, fallback, savedBranch });
  const savedNote = values.saved === 'yes' ? ` ${t('Saved on this environment.')}` : '';
  const message = values.known === 'yes'
    ? t('Branch “{branch}” wasn’t found locally or on origin. Using “{fallback}” instead.', { branch: values.branch, fallback: values.fallback }) + savedNote
    : t('Branch “{branch}” wasn’t found locally or on origin.', { branch: values.branch }) + savedNote;
  return { message, key: uniqueKey };
}
