export function canonicalPhoneInput(input: string) {
  const clean = input.replace(/[\s()-]/g, '')
  return clean.replace(/^\+521(\d{10})$/, '+52$1')
}
