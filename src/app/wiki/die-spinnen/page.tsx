import type { Metadata } from 'next';
import RubricList, { rubricTitle } from '../RubricList';

export const dynamic = 'force-dynamic';

type Props = { searchParams: Record<string, string | string[] | undefined> };

export function generateMetadata({ searchParams }: Props): Metadata {
  return { title: rubricTitle('spinnen', searchParams) };
}

export default function Page({ searchParams }: Props) {
  return <RubricList rubric="spinnen" searchParams={searchParams} />;
}
