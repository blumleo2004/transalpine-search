'use client';

import s from './wiki.module.css';

/** Reihenfolge-Auswahl: sendet das GET-Formular beim Wechsel ab; ohne JS über den Knopf. */
export default function SortSelect({ value }: { value: string }) {
  return (
    <select
      className={s.sortSelect}
      id="sort"
      name="sort"
      defaultValue={value}
      onChange={(ev) => ev.currentTarget.form?.requestSubmit()}
    >
      <option value="neu">Neueste zuerst</option>
      <option value="alt">Älteste zuerst</option>
      <option value="name">Name A–Z</option>
    </select>
  );
}
