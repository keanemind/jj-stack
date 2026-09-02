import * as readline from "node:readline/promises";

/**
 * Ask the user a yes/no question on stdin/stdout. Defaults to "no" on an
 * empty answer, since this is used for confirming destructive actions.
 */
export async function confirmPrompt(message: string): Promise<boolean> {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });
  try {
    const answer = await rl.question(`${message} (y/N) `);
    return /^y(es)?$/i.test(answer.trim());
  } finally {
    rl.close();
  }
}
