#!/usr/bin/env bash
# Matriz reproducible del TP 15.
# Uso: con el servidor levantado en http://localhost:3000,
#   bash scripts/pruebas-matriz-tp15.sh
# No imprime tokens, cookies ni contraseñas: solo estados y campos elegidos.

set -u

# Las claves ficticias de las cuentas de práctica se pasan por entorno.
# No se versionan en el repositorio ni se imprimen en la salida.
if [ -z "${ANA_CLAVE:-}" ] || [ -z "${BRUNO_CLAVE:-}" ]; then
  echo "Definí ANA_CLAVE y BRUNO_CLAVE en el entorno antes de ejecutar la matriz." >&2
  echo "Ejemplo: ANA_CLAVE='...' BRUNO_CLAVE='...' bash scripts/pruebas-matriz-tp15.sh" >&2
  exit 1
fi

BASE="${BASE:-http://localhost:3000}"
WORK="$(mktemp -d)"
COOKIES="$WORK/cookies.txt"
ANON="$WORK/cookies-anon.txt"
TMP="$WORK/body.json"
CASOS=0
OK=0

limpiar() {
  rm -rf "$WORK"
}
trap limpiar EXIT

check() {
  local nombre="$1" esperado="$2" obtenido="$3" marca
  CASOS=$((CASOS + 1))
  if [ "$esperado" = "$obtenido" ]; then
    marca="OK"
    OK=$((OK + 1))
  else
    marca="REVISAR"
  fi
  printf '[%02d] %-56s esperado %-4s obtenido %-4s %s\n' \
    "$CASOS" "$nombre" "$esperado" "$obtenido" "$marca"
}

estado() {
  curl -s -o "$TMP" -w '%{http_code}' "$@"
}

campo() {
  jq -r "$1" "$TMP" 2>/dev/null
}

token_de() {
  curl -s -b "$1" -c "$1" "$BASE/api/auth/csrf" | jq -r .csrfToken
}

# --------------------------------------------------- preflight de entregables
# Esta sección no usa HTTP: comprueba que los entregables declarados estén
# realmente en el repositorio y que el .env privado no esté versionado.
for archivo in \
  .env.example \
  .gitignore \
  package.json \
  package-lock.json \
  eslint.config.js \
  src/app.js \
  src/index.js \
  views/layouts/main.ejs \
  views/reservas/lista.ejs \
  public/css/estilos.css \
  scripts/crear-datos-practica.js \
  scripts/pruebas-matriz-tp15.sh \
  evidencias/REGISTRO-TP15.md \
  evidencias/MATRIZ-TP15.md; do
  if [ -f "$archivo" ]; then
    check "Entregable $archivo" presente presente
  else
    check "Entregable $archivo" presente ausente
  fi
done

if git ls-files --error-unmatch .env >/dev/null 2>&1; then
  check "Archivo .env fuera de Git" ausente presente
else
  check "Archivo .env fuera de Git" ausente ausente
fi

if [ -f .env.example ] \
  && grep -q 'USUARIO:CLAVE@HOST' .env.example \
  && grep -q '^SESSION_SECRET=$' .env.example \
  && ! grep -q 'mongodb.net' .env.example; then
  check "Plantilla .env.example sin credenciales" limpia limpia
else
  check "Plantilla .env.example sin credenciales" limpia expuesta
fi

# ---------------------------------------------------------------- preparación
ANA_ID=""
BRUNO_ID=""
ANA_RES=""
BRUNO_RES=""
HISTORICA=""
DESCARTABLE=""

token_anon=$(token_de "$ANON")
printf 'Token anónimo: %s caracteres\n' "${#token_anon}"

# ------------------------------------------------------------------- API auth
c=$(estado -b "$ANON" -c "$ANON" "$BASE/api/auth/csrf")
check "API GET /api/auth/csrf" 200 "$c"

c=$(estado -b "$ANON" -H 'Content-Type: application/json' \
  -H "X-CSRF-Token: $token_anon" \
  -d '{"estudiante":"Anónimo","email":"anonimo@example.com","sala":"Sala Norte","fecha":"2026-12-22","turno":"Mañana","personas":1}' \
  "$BASE/api/reservas")
check "API POST /api/reservas sin sesión" 401 "$c"

c=$(estado -b "$ANON" -c "$ANON" -H 'Content-Type: application/json' \
  -H "X-CSRF-Token: $token_anon" \
  -d "{\"email\":\"ana15@example.com\",\"clave\":\"$ANA_CLAVE\"}" \
  "$BASE/api/auth/login")
check "API POST /api/auth/login con token anónimo" 200 "$c"
ANA_ID=$(campo .usuario.id)

token_ana=$(token_de "$ANON")
if [ -n "$token_ana" ] && [ "$token_ana" != "$token_anon" ]; then
  check "API token renovado tras el login" distinto distinto
else
  check "API token renovado tras el login" distinto igual
fi

# ------------------------------------------------------------------- alta propia
c=$(estado -b "$ANON" -H 'Content-Type: application/json' \
  -H "X-CSRF-Token: $token_ana" \
  -d '{"estudiante":"Ana Matriz","email":"ana.matriz@example.com","sala":"Sala Norte","fecha":"2026-12-20","turno":"Mañana","personas":2,"propietario":"000000000000000000000000"}' \
  "$BASE/api/reservas")
check "API POST /api/reservas con propietario inyectado" 201 "$c"
NUEVA=$(campo .id)
DUENO=$(campo .propietario)
check "API alta guarda el dueño de la sesión" "$ANA_ID" "$DUENO"

c=$(estado -b "$ANON" "$BASE/api/reservas/$NUEVA")
check "API GET reserva recién creada" 200 "$c"

c=$(estado -b "$ANON" -X PUT -H 'Content-Type: application/json' \
  -H "X-CSRF-Token: $token_ana" \
  -d '{"estudiante":"Ana Matriz Editada","email":"ana.matriz@example.com","sala":"Sala Sur","fecha":"2026-12-21","turno":"Tarde","personas":3,"estado":"confirmada"}' \
  "$BASE/api/reservas/$NUEVA")
check "API PUT propia" 200 "$c"
check "API PUT conserva el propietario" "$ANA_ID" "$(campo .propietario)"

c=$(estado -b "$ANON" -X PATCH -H 'Content-Type: application/json' \
  -H "X-CSRF-Token: $token_ana" -d '{"personas":4}' "$BASE/api/reservas/$NUEVA")
check "API PATCH propia" 200 "$c"
check "API PATCH cambia solo personas" 4 "$(campo .personas)"

c=$(estado -b "$ANON" "$BASE/api/reservas/$NUEVA/autor")
check "API GET autor propio" 200 "$c"
check "API autor propio devuelve email" "ana15@example.com" "$(campo '.autor.email // ""')"

c=$(estado -b "$ANON" -X PATCH -H 'Content-Type: application/json' \
  -d '{"personas":5}' "$BASE/api/reservas/$NUEVA")
check "API PATCH sin X-CSRF-Token" 403 "$c"

c=$(estado -b "$ANON" -X PATCH -H 'Content-Type: application/json' \
  -H "X-CSRF-Token: $token_anon" -d '{"personas":5}' "$BASE/api/reservas/$NUEVA")
check "API PATCH con token anterior al login" 403 "$c"

c=$(estado -b "$ANON" -X DELETE -H "X-CSRF-Token: $token_ana" "$BASE/api/reservas/$NUEVA")
check "API DELETE propia" 204 "$c"

c=$(estado -b "$ANON" "$BASE/api/reservas/$NUEVA")
check "API GET reserva borrada" 404 "$c"

# ------------------------------------------------------------------ logout / anon
c=$(estado -b "$ANON" -c "$ANON" -X POST -H "X-CSRF-Token: $token_ana" "$BASE/api/auth/salir")
check "API POST /api/auth/salir" 204 "$c"

c=$(estado -b "$ANON" "$BASE/api/auth/sesion")
check "API GET /api/auth/sesion tras salir" 401 "$c"

token_post=$(token_de "$ANON")
if [ -n "$token_post" ] && [ "$token_post" != "$token_ana" ]; then
  check "API token renovado tras el logout" distinto distinto
else
  check "API token renovado tras el logout" distinto igual
fi

# --------------------------------------------------------------- segunda cuenta
c=$(estado -b "$ANON" -c "$ANON" -H 'Content-Type: application/json' \
  -H "X-CSRF-Token: $token_post" \
  -d "{\"email\":\"bruno15@example.com\",\"clave\":\"$BRUNO_CLAVE\"}" \
  "$BASE/api/auth/login")
check "API login de Bruno" 200 "$c"
BRUNO_ID=$(campo .usuario.id)

token_bruno=$(token_de "$ANON")

ANA_RES=$(curl -s "$BASE/api/reservas/consulta?q=Ana%20Alba" | jq -r '.datos[0].id')
BRUNO_RES=$(curl -s "$BASE/api/reservas/consulta?q=Bruno%20Ejemplo" | jq -r '.datos[0].id')
HISTORICA=$(curl -s "$BASE/api/reservas/consulta?q=Hist%C3%B3rica" | jq -r '.datos[0].id')
DESCARTABLE=$(curl -s "$BASE/api/reservas/consulta?q=Bruno%20Descartable" | jq -r '.datos[0].id')

for verbo in PUT PATCH; do
  if [ "$verbo" = "PUT" ]; then
    # Reemplazo completo: cuerpo con los siete campos.
    CUERPO='{"estudiante":"Intruso","email":"intruso@example.com","sala":"Sala Sur","fecha":"2026-12-23","turno":"Tarde","personas":1,"estado":"confirmada"}'
  else
    # Cambio parcial: el validador solo acepta los campos parciales permitidos.
    CUERPO='{"personas":5}'
  fi

  c=$(estado -b "$ANON" -X "$verbo" -H 'Content-Type: application/json' \
    -H "X-CSRF-Token: $token_bruno" -d "$CUERPO" \
    "$BASE/api/reservas/$ANA_RES")
  check "API $verbo sobre reserva de Ana" 403 "$c"
done

c=$(estado -b "$ANON" -X DELETE -H "X-CSRF-Token: $token_bruno" "$BASE/api/reservas/$ANA_RES")
check "API DELETE sobre reserva de Ana" 403 "$c"

curl -s "$BASE/api/reservas/$ANA_RES" -o "$TMP"
check "API datos intactos tras los 403" "Ana Alba|2|pendiente|$ANA_ID" \
  "$(campo '.estudiante+"|"+(.personas|tostring)+"|"+.estado+"|"+.propietario')"

c=$(estado -b "$ANON" "$BASE/api/reservas/$ANA_RES/autor")
check "API autor ajeno" 403 "$c"

c=$(estado -b "$ANON" "$BASE/api/reservas/$BRUNO_RES/autor")
check "API autor propio de Bruno" 200 "$c"
check "API autor de Bruno devuelve su email" "bruno15@example.com" "$(campo '.autor.email // ""')"

c=$(estado -b "$ANON" -X DELETE -H "X-CSRF-Token: $token_bruno" "$BASE/api/reservas/$DESCARTABLE")
check "API DELETE descartable propia" 204 "$c"
c=$(estado -b "$ANON" -X DELETE -H "X-CSRF-Token: $token_bruno" "$BASE/api/reservas/$DESCARTABLE")
check "API DELETE repetido" 404 "$c"

c=$(estado -b "$ANON" -X PUT -H 'Content-Type: application/json' \
  -H "X-CSRF-Token: $token_bruno" -d '{"estudiante":"Solo nombre"}' "$BASE/api/reservas/$BRUNO_RES")
check "API PUT con cuerpo incompleto" 400 "$c"

c=$(estado -b "$ANON" -X PATCH -H 'Content-Type: application/json' \
  -H "X-CSRF-Token: $token_bruno" -d '{"personas":2}' "$BASE/api/reservas/000000000000000000000000")
check "API PATCH con ID válido inexistente" 404 "$c"

c=$(estado -b "$ANON" -X PATCH -H 'Content-Type: application/json' \
  -H "X-CSRF-Token: $token_bruno" -d '{"personas":2}' "$BASE/api/reservas/abc")
check "API PATCH con ID mal formado" 400 "$c"

# ------------------------------------------------------------------- histórica
c=$(estado "$BASE/api/reservas/$HISTORICA")
check "API GET reserva histórica" 200 "$c"
check "API histórica sin propietario" "null" "$(campo .propietario)"
c=$(estado -b "$ANON" -X PATCH -H 'Content-Type: application/json' \
  -H "X-CSRF-Token: $token_bruno" -d '{"personas":2}' "$BASE/api/reservas/$HISTORICA")
check "API PATCH a reserva histórica" 403 "$c"

# --------------------------------------------------------------------- público
curl -s "$BASE/api/reservas/consulta?limite=20" -o "$TMP"
c=$(estado "$BASE/api/reservas/consulta?limite=20")
check "API consulta pública" 200 "$c"
if grep -q 'claveHash\|ana15@example.com\|bruno15@example.com' "$TMP"; then
  check "API listado sin hash ni email de cuentas" limpio expuesto
else
  check "API listado sin hash ni email de cuentas" limpio limpio
fi

# ------------------------------------------------------------------- web: login
SIN="$WORK/sin.txt"
touch "$SIN"

c=$(estado -b "$SIN" "$BASE/reservas/nueva")
check "Web GET /reservas/nueva sin sesión" 303 "$c"
c=$(estado -b "$SIN" "$BASE/reservas/$ANA_RES/editar")
check "Web GET editar sin sesión" 303 "$c"
c=$(estado -b "$SIN" "$BASE/reservas/$ANA_RES/autor")
check "Web GET autor sin sesión" 303 "$c"

c=$(estado -b "$SIN" -c "$SIN" "$BASE/auth/login")
check "Web GET /auth/login" 200 "$c"
curl -s -b "$SIN" -c "$SIN" "$BASE/auth/login" -o "$TMP"
forma=$(grep -o 'name="_csrf" value="[^"]*"' "$TMP" | head -1 | sed 's/.*value="//;s/"$//')

c=$(estado -b "$SIN" -c "$SIN" --data-urlencode "email=ana15@example.com" \
  --data-urlencode "clave=$ANA_CLAVE" "$BASE/auth/login")
check "Web POST login sin _csrf" 403 "$c"

c=$(estado -b "$SIN" -c "$SIN" --data-urlencode "_csrf=$forma" \
  --data-urlencode "email=ana15@example.com" \
  --data-urlencode "clave=$ANA_CLAVE" "$BASE/auth/login")
check "Web POST login con _csrf" 303 "$c"

ANA_RES=$(curl -s "$BASE/api/reservas/consulta?q=Ana%20Alba" | jq -r '.datos[0].id')
c=$(estado -b "$SIN" -c "$SIN" "$BASE/reservas/nueva")
check "Web GET /reservas/nueva con sesión" 200 "$c"
curl -s -b "$SIN" -c "$SIN" "$BASE/reservas/nueva" -o "$TMP"
if grep -q 'name="_csrf"' "$TMP"; then
  check "Web formulario incluye _csrf" presente presente
else
  check "Web formulario incluye _csrf" presente ausente
fi

# ------------------------------------------------------------------ web: ajenas
c=$(estado -b "$SIN" "$BASE/reservas/$BRUNO_RES/editar")
check "Web GET editar reserva ajena" 403 "$c"
c=$(estado -b "$SIN" "$BASE/reservas/$BRUNO_RES/autor")
check "Web GET autor ajeno" 403 "$c"

curl -s -b "$SIN" -c "$SIN" "$BASE/reservas/$ANA_RES/editar" -o "$TMP"
forma=$(grep -o 'name="_csrf" value="[^"]*"' "$TMP" | head -1 | sed 's/.*value="//;s/"$//')

c=$(estado -b "$SIN" --data-urlencode "estudiante=Intruso" \
  --data-urlencode "email=intruso@example.com" --data-urlencode "sala=Sala Sur" \
  --data-urlencode "fecha=2026-12-25" --data-urlencode "turno=Tarde" \
  --data-urlencode "personas=2" --data-urlencode "estado=pendiente" \
  "$BASE/reservas/$ANA_RES/editar")
check "Web POST editar propia sin _csrf" 403 "$c"

curl -s "$BASE/api/reservas/$ANA_RES" -o "$TMP"
check "Web sin _csrf no modifica datos" "Ana Alba" "$(campo .estudiante)"

c=$(estado -b "$SIN" --data-urlencode "_csrf=$forma" \
  --data-urlencode "estudiante=Ana Alba" --data-urlencode "email=ana.alba@example.com" \
  --data-urlencode "sala=Sala Norte" --data-urlencode "fecha=2026-12-15" \
  --data-urlencode "turno=Mañana" --data-urlencode "personas=2" \
  --data-urlencode "estado=pendiente" "$BASE/reservas/$ANA_RES/editar")
check "Web POST editar propia con _csrf" 303 "$c"

curl -s -b "$SIN" -c "$SIN" "$BASE/reservas/$ANA_RES/estado" -o "$TMP"
forma=$(grep -o 'name="_csrf" value="[^"]*"' "$TMP" | head -1 | sed 's/.*value="//;s/"$//')
c=$(estado -b "$SIN" --data-urlencode "_csrf=$forma" \
  --data-urlencode "estado=confirmada" "$BASE/reservas/$ANA_RES/estado")
check "Web POST estado propia" 303 "$c"
ESTADO=$(curl -s "$BASE/api/reservas/$ANA_RES" | jq -r .estado)
check "Web estado aplicado" "confirmada" "$ESTADO"

# vuelvo al estado documentado
curl -s -b "$SIN" -c "$SIN" "$BASE/reservas/$ANA_RES/estado" -o "$TMP"
forma=$(grep -o 'name="_csrf" value="[^"]*"' "$TMP" | head -1 | sed 's/.*value="//;s/"$//')
curl -s -b "$SIN" -o /dev/null --data-urlencode "_csrf=$forma" \
  --data-urlencode "estado=pendiente" "$BASE/reservas/$ANA_RES/estado"

# --------------------------------------------------------------- web: vista HTML
curl -s -b "$SIN" "$BASE/reservas?limite=20" -o "$TMP"
n=$(grep -oE 'href="/reservas/[a-f0-9]+/editar"' "$TMP" | wc -l | tr -d ' ')
check "Web listado con Ana: enlaces de edición" 3 "$n"

curl -s "$BASE/reservas?limite=20" -o "$TMP"
n=$(grep -oE 'href="/reservas/[a-f0-9]+/editar"' "$TMP" | wc -l | tr -d ' ')
check "Web listado sin sesión: enlaces de edición" 0 "$n"

curl -s -b "$SIN" "$BASE/reservas/$HISTORICA" -o "$TMP"
if grep -q 'anterior a la regla de propiedad' "$TMP"; then
  check "Web histórica muestra aviso" presente presente
else
  check "Web histórica muestra aviso" presente ausente
fi
c=$(estado -b "$SIN" "$BASE/reservas/$HISTORICA/editar")
check "Web editar histórica" 403 "$c"

# ------------------------------------------------------------- CRUD web propio
curl -s -b "$SIN" -c "$SIN" "$BASE/reservas/nueva" -o "$TMP"
forma=$(grep -o 'name="_csrf" value="[^"]*"' "$TMP" | head -1 | sed 's/.*value="//;s/"$//')
c=$(estado -b "$SIN" --data-urlencode "_csrf=$forma" \
  --data-urlencode "estudiante=Alta Web Matriz" --data-urlencode "email=alta.web@example.com" \
  --data-urlencode "sala=Sala Multimedia" --data-urlencode "fecha=2026-12-26" \
  --data-urlencode "turno=Noche" --data-urlencode "personas=2" "$BASE/reservas")
check "Web POST alta propia" 302 "$c"

ALTA=$(curl -s "$BASE/api/reservas/consulta?q=Alta%20Web%20Matriz" | jq -r '.datos[0].id')
curl -s -b "$SIN" -c "$SIN" "$BASE/reservas/$ALTA/eliminar" -o "$TMP"
forma=$(grep -o 'name="_csrf" value="[^"]*"' "$TMP" | head -1 | sed 's/.*value="//;s/"$//')
c=$(estado -b "$SIN" --data-urlencode "_csrf=$forma" \
  --data-urlencode "confirmar=si" "$BASE/reservas/$ALTA/eliminar")
check "Web POST eliminar propia" 303 "$c"
c=$(estado "$BASE/api/reservas/$ALTA")
check "Web alta eliminada" 404 "$c"

# -------------------------------------------------------------------- seguridad
curl -s -o "$TMP" -D "$WORK/headers.txt" "$BASE/"
c=$(curl -s -o /dev/null -w '%{http_code}' "$BASE/css/estilos.css")
check "Web GET /css/estilos.css" 200 "$c"
if grep -qi '^content-security-policy:' "$WORK/headers.txt"; then
  check "Cabecera Content-Security-Policy" presente presente
else
  check "Cabecera Content-Security-Policy" presente ausente
fi
if grep -qi '^strict-transport-security:' "$WORK/headers.txt"; then
  check "HSTS ausente en desarrollo" ausente presente
else
  check "HSTS ausente en desarrollo" ausente ausente
fi

# ------------------------------------------------------------------- web y API
API_TOTAL=$(curl -s "$BASE/api/reservas/consulta?q=ana&sala=Sala%20Norte&limite=2" | jq -r .total)
API_N=$(curl -s "$BASE/api/reservas/consulta?q=ana&sala=Sala%20Norte&limite=2" | jq -r '.datos | length')
curl -s "$BASE/reservas?q=ana&sala=Sala%20Norte&limite=2" -o "$TMP"
n=$(grep -o 'class="reserva-card"' "$TMP" | wc -l | tr -d ' ')
WEB_TOTAL=$(grep -oE '[0-9]+ reservas encontradas' "$TMP" | head -1 | grep -oE '^[0-9]+')
check "Web y API comparten total" "$API_TOTAL" "$WEB_TOTAL"
check "Web muestra los mismos resultados" "$API_N" "$n"

# ------------------------------------------------------------------------ límite
for i in 1 2 3 4 5; do
  c=$(estado -b "$ANON" -H 'Content-Type: application/json' \
    -H "X-CSRF-Token: $token_bruno" \
    -d '{"email":"bruno15@example.com","clave":"Clave-equivocada-15"}' \
    "$BASE/api/auth/login")
  check "API login con clave incorrecta ($i)" 401 "$c"
done
c=$(estado -b "$ANON" -D "$WORK/429.txt" -H 'Content-Type: application/json' \
  -H "X-CSRF-Token: $token_bruno" \
  -d '{"email":"bruno15@example.com","clave":"Clave-equivocada-15"}' \
  "$BASE/api/auth/login")
check "API sexto intento" 429 "$c"
if grep -qi '^retry-after:' "$WORK/429.txt"; then
  check "API cabecera Retry-After" presente presente
else
  check "API cabecera Retry-After" presente ausente
fi

# El límite es compartido por IP entre la API y el formulario web. El POST web
# exige token CSRF, así que se obtiene uno nuevo antes de comprobar el 429.
BLOQ="$WORK/cookies-bloq.txt"
curl -s -b "$BLOQ" -c "$BLOQ" "$BASE/auth/login" -o "$TMP"
forma=$(grep -o 'name="_csrf" value="[^"]*"' "$TMP" | head -1 | sed 's/.*value="//;s/"$//')
c=$(estado -b "$BLOQ" -c "$BLOQ" --data-urlencode "_csrf=$forma" \
  --data-urlencode "email=bruno15@example.com" \
  --data-urlencode "clave=Clave-equivocada-15" "$BASE/auth/login")
check "Web login bloqueado por el mismo contador" 429 "$c"

printf '\nResumen: %d de %d casos coinciden con lo esperado.\n' "$OK" "$CASOS"

if [ "$OK" -ne "$CASOS" ]; then
  exit 1
fi
