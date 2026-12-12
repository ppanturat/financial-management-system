/**
 * LINE push (D20): A fills this in. Gets the LINE user ids of the recipients
 * who linked LINE, and the same text as the in-app row. It runs after commit,
 * in parallel with the email, with a 5 s timeout; a thrown error is logged.
 */
export async function sendLine(
  _lineUserIds: string[],
  _message: string,
): Promise<void> {}
