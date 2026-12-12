#!/bin/sh
set -eu
SITE_URL="${SITE_URL:-https://nauarch.rampartlabs.xyz}"
REALM="${REALM:-gno.land/r/g1h4uze80ughjth8g3pv9dqmempg9j29zzktvql4/nauarch/v6}"
RPC="${RPC:-https://rpc.onyx.testnets.gno.land:443}"
CHAIN="${CHAIN:-onyx-1}"
OUT="${OUT:-/var/www/nauarch}"
cd "$(dirname "$0")/../web"
STAGE="$(mktemp -d)"
VITE_SITE_URL="$SITE_URL" VITE_API_URL="$SITE_URL" VITE_GNO_RPC_URL="$RPC" VITE_GNO_CHAIN_ID="$CHAIN" VITE_NAUARCH_REALM="$REALM" \
  VITE_EXPLORER_URL=https://gnoscan.io VITE_GNOWEB_URL=https://onyx.testnets.gno.land VITE_REPO_URL="${REPO_URL:-https://github.com/UnityNodes/nauarch}" \
  npx vite build --outDir "$STAGE" --emptyOutDir
find "$STAGE" -name "*.glb" -exec zstd -q -19 -k {} \; -exec gzip -9 -k {} \;
rsync -a --delete --chmod=Da+rx,Fa+r "$STAGE"/ "$OUT"/
rm -rf "${STAGE:?}"
echo "site deployed to $OUT for $REALM"
