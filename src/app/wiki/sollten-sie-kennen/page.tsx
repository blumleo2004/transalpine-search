import type { Metadata } from 'next';
import RubricList, { rubricTitle } from '../RubricList';

export const dynamic = 'force-dynamic';

type Props = { searchParams: Record<string, string | string[] | undefined> };

export function generateMetadata({ searchParams }: Props): Metadata {
  return { title: rubricTitle('kennen', searchParams) };
}

export default function Page({ searchParams }: Props) {
  return <RubricList rubric="kennen" searchParams={searchParams} />;
}
