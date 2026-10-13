'use client';

import { useEffect, useState } from 'react';

type PageDateProps = {
  value: string;
  time?: boolean;
};

export function PageDate({ value, time = false }: PageDateProps) {
  // Use the same time zone on the server and the first browser render.
  const [timeZone, setTimeZone] = useState('UTC');
  useEffect(() => {
    setTimeZone(Intl.DateTimeFormat().resolvedOptions().timeZone);
  }, []);

  const format = new Intl.DateTimeFormat('en', {
    dateStyle: 'medium',
    timeStyle: time ? 'short' : undefined,
    timeZone,
  });

  return <time dateTime={value} title={value}>{format.format(new Date(value))}</time>;
}
