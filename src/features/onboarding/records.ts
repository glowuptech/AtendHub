export type Saved = { section: string; revision: number; answers: string[] };
export async function loadOnboarding(url: string): Promise<Saved[]> {
  const response = await fetch(url);
  const body = await response.json();
  if (!response.ok) throw new Error(body.error);
  return body;
}
