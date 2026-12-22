export async function fetchWord(word) {
  const response = await fetch(
    `https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(word)}`
  );

  if (!response.ok) {
    throw new Error(`No definition found for "${word}"`);
  }

  const data = await response.json();
  return data[0];
}