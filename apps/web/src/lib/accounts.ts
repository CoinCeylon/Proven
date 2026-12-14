/**
 * The wallet is the account. Role test accounts are hidden unless VITE_TEST_ACCOUNTS=on,
 * so a developer can still try the advisor, treasurer, auditor and admin screens.
 * It is read on each call so tests can change it.
 */
export function testAccountsEnabled(): boolean {
  return import.meta.env.VITE_TEST_ACCOUNTS === 'on';
}

/** `addr_test1qz…2123`: enough of the start and end to recognise a wallet. */
export function shortAddress(address: string): string {
  return address.length <= 18 ? address : `${address.slice(0, 13)}…${address.slice(-4)}`;
}
