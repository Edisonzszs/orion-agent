// Orion ships no native phone app. Both store entries stay closed and the
// settings panel points people at the browser (H5) connection instead. This
// is the single place to open them should a native app ever ship.
export const mobileAppLinks: { android: string | null, testFlight: string | null } = {
  android: null,
  testFlight: null,
}
