#!/bin/sh
# Creates the self-signed code-signing certificate that scripts/sign-local.mjs signs the local Mac build with, so macOS
# privacy grants (Accessibility / Device Control and Data Access, Screen Recording) survive rebuilding and reinstalling.
# Run it once; it does nothing when the identity already exists. It only adds a certificate and its private key to the
# keychain (login keychain by default); it does not change trust settings or any system setting.
#
#   sh app/scripts/make-local-signing-cert.sh [keychain]
#
# OPENCLAUDE_SIGN_IDENTITY_NAME overrides the certificate name (default "OpenClaude Local Code Signing"; sign-local.mjs
# looks for that name unless OPENCLAUDE_SIGN_IDENTITY says otherwise).
#
# The same certificate can be made by hand instead: Keychain Access › Certificate Assistant › Create a Certificate…,
# Name "OpenClaude Local Code Signing", Identity Type "Self-Signed Root", Certificate Type "Code Signing".
#
# The first build signed with it may ask for the login keychain password so codesign can use the key; choose
# "Always Allow". Keep the certificate: deleting it and making a new one changes the requirement once more.
set -eu

name="${OPENCLAUDE_SIGN_IDENTITY_NAME:-OpenClaude Local Code Signing}"
keychain="${1:-$HOME/Library/Keychains/login.keychain-db}"

if security find-identity -p codesigning "$keychain" | grep -F "\"$name\"" >/dev/null; then
  echo "A code-signing identity named \"$name\" is already in $keychain:"
  security find-identity -p codesigning "$keychain" | grep -F "\"$name\"" | sort -u
  exit 0
fi

# LibreSSL (/usr/bin/openssl) writes a PKCS#12 file `security import` reads; OpenSSL 3 needs -legacy for that.
openssl=/usr/bin/openssl
legacy=
if ! "$openssl" version | grep -q LibreSSL; then legacy=-legacy; fi

work="$(mktemp -d "${TMPDIR:-/tmp}/openclaude-signing.XXXXXX")"
trap 'rm -rf "$work"' EXIT
umask 077
cat >"$work/cert.conf" <<EOF
[req]
distinguished_name = dn
prompt = no
x509_extensions = ext
[dn]
CN = $name
[ext]
basicConstraints = critical, CA:false
keyUsage = critical, digitalSignature
extendedKeyUsage = critical, codeSigning
subjectKeyIdentifier = hash
EOF
"$openssl" req -x509 -newkey rsa:2048 -sha256 -days 7300 -nodes -config "$work/cert.conf" \
  -keyout "$work/key.pem" -out "$work/cert.pem" 2>/dev/null
# `security import` rejects a PKCS#12 file with an empty password, so use a throwaway one.
pass="$(LC_ALL=C tr -dc 'A-Za-z0-9' </dev/urandom | head -c 24)"
"$openssl" pkcs12 -export $legacy -inkey "$work/key.pem" -in "$work/cert.pem" -name "$name" \
  -out "$work/identity.p12" -passout "pass:$pass"
# -T lets codesign use the private key; -x keeps the key from being exported again.
security import "$work/identity.p12" -k "$keychain" -f pkcs12 -P "$pass" -x -T /usr/bin/codesign >/dev/null

echo "Created code-signing identity \"$name\" in $keychain:"
security find-identity -p codesigning "$keychain" | grep -F "\"$name\"" | sort -u
echo "The next package build signs with it. Grant Accessibility / Screen Recording to that build once; later builds keep the grant."
