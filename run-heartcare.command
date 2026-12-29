#!/bin/zsh -il
# ================================================================
#  HeartCare — chạy dự án trên macOS (không cần Docker/PostgreSQL)
#  Nhấp đúp file này trong Finder. Ctrl+C để dừng.
#  Backend : http://localhost:8080  (H2 lưu tại backend/data/)
#  Frontend: http://localhost:5173
# ================================================================
cd "$(dirname "$0")" || exit 1
ROOT="$(pwd)"
LOGS="$ROOT/.run-logs"; mkdir -p "$LOGS"
B=$'\e[1m'; G=$'\e[32m'; R=$'\e[31m'; Y=$'\e[33m'; N=$'\e[0m'
step() { echo "\n${B}▶ $1${N}"; }
fail() { echo "${R}✖ $1${N}"; echo "\nNhấn Enter để đóng…"; read; exit 1; }

# --- Dừng phiên cũ nếu còn chạy ---
for f in "$LOGS"/*.pid(N); do kill "$(cat "$f")" 2>/dev/null; rm -f "$f"; done
for port in 8080 5173; do
  pid=$(lsof -ti tcp:$port -sTCP:LISTEN 2>/dev/null)
  if [ -n "$pid" ]; then
    echo "${Y}Cổng $port đang bị chiếm (PID $pid: $(ps -p $pid -o comm= 2>/dev/null)). Đang dừng để chạy lại…${N}"
    kill $pid 2>/dev/null; sleep 2
  fi
done

# --- Java 17+ ---
step "Tìm JDK 17+"
jdk_ok() { [ -x "$1/bin/javac" ] && "$1/bin/java" -version 2>&1 | grep -qE 'version "(1[7-9]|[2-9][0-9])'; }
JAVA_HOME_FOUND=""
# Ưu tiên bản LTS 21/17 (ổn định nhất với Spring Boot 3.4), sau đó mới tới bản mới hơn
for v in 21 17 25 17+; do
  JH=$(/usr/libexec/java_home -v $v 2>/dev/null) && jdk_ok "$JH" && { JAVA_HOME_FOUND="$JH"; break; }
done
if [ -z "$JAVA_HOME_FOUND" ]; then
  for d in "$HOME"/Library/Java/JavaVirtualMachines/*/Contents/Home(N) /Library/Java/JavaVirtualMachines/*/Contents/Home(N) /opt/homebrew/opt/openjdk*/libexec/openjdk.jdk/Contents/Home(N) /usr/local/opt/openjdk*/libexec/openjdk.jdk/Contents/Home(N); do
    jdk_ok "$d" && { JAVA_HOME_FOUND="$d"; break; }
  done
fi
[ -z "$JAVA_HOME_FOUND" ] && fail "Không tìm thấy JDK 17 trở lên.
  Cách nhanh: mở IntelliJ → File › Project Structure › SDK › Add SDK › Download JDK (chọn 21), rồi chạy lại file này.
  Hoặc: brew install openjdk@21"
export JAVA_HOME="$JAVA_HOME_FOUND"; export PATH="$JAVA_HOME/bin:$PATH"
echo "${G}✔${N} $("$JAVA_HOME/bin/java" -version 2>&1 | head -1)  ($JAVA_HOME)"

# --- Maven ---
step "Tìm Maven"
MVN=""
if command -v mvn >/dev/null; then MVN="mvn"
else
  for m in "/Applications/IntelliJ IDEA.app/Contents/plugins/maven/lib/maven3" "/Applications/IntelliJ IDEA CE.app/Contents/plugins/maven/lib/maven3" "$HOME"/Applications/IntelliJ*.app/Contents/plugins/maven/lib/maven3(N) "$HOME"/.m2/wrapper/dists/apache-maven-*/*/apache-maven-*(N) "$HOME"/.m2/wrapper/dists/apache-maven-*/*(N); do
    if [ -f "$m/bin/mvn" ]; then MVN="sh $m/bin/mvn"; break; fi
  done
fi
[ -z "$MVN" ] && fail "Không tìm thấy Maven. Cài bằng: brew install maven  (hoặc cài IntelliJ IDEA)."
echo "${G}✔${N} $(${=MVN} -v 2>/dev/null | head -1)"

# --- Node ---
step "Tìm Node.js"
command -v npm >/dev/null || fail "Không tìm thấy Node.js/npm. Cài tại https://nodejs.org (bản LTS) rồi chạy lại."
echo "${G}✔${N} node $(node -v), npm $(npm -v)"

# --- Build backend ---
step "Build backend (lần đầu tải thư viện Maven, có thể mất 2–5 phút)…"
cd "$ROOT/backend"
${=MVN} -B -q -DskipTests package > "$LOGS/backend-build.log" 2>&1 || {
  echo "${R}Build backend lỗi. 40 dòng cuối log:${N}"; grep -E 'ERROR|error:' "$LOGS/backend-build.log" | head -40
  fail "Xem đầy đủ: $LOGS/backend-build.log"
}
JAR=$(ls target/heartcare-backend-*.jar | grep -v original | head -1)
echo "${G}✔${N} $JAR"

# --- Chạy backend ---
step "Khởi động backend (profile local, H2)…"
java -Dnet.bytebuddy.experimental=true -jar "$JAR" --spring.profiles.active=local > "$LOGS/backend.log" 2>&1 &
echo $! > "$LOGS/backend.pid"
for i in {1..90}; do
  curl -sf http://localhost:8080/api/v1/specialties >/dev/null && break
  kill -0 "$(cat "$LOGS/backend.pid")" 2>/dev/null || { tail -40 "$LOGS/backend.log"; fail "Backend dừng khi khởi động. Log: $LOGS/backend.log"; }
  sleep 2; printf "."
done
curl -sf http://localhost:8080/api/v1/specialties >/dev/null || fail "Backend không phản hồi sau 3 phút. Log: $LOGS/backend.log"
echo "\n${G}✔ Backend chạy tại http://localhost:8080${N}  (Swagger: http://localhost:8080/swagger-ui.html)"

# --- Chạy frontend ---
step "Khởi động frontend…"
cd "$ROOT/frontend"
[ -d node_modules ] || npm install --no-audit --no-fund
npm run dev -- --port 5173 --strictPort > "$LOGS/frontend.log" 2>&1 &
echo $! > "$LOGS/frontend.pid"
for i in {1..30}; do curl -sf http://localhost:5173 >/dev/null && break; sleep 1; done
curl -sf http://localhost:5173 >/dev/null || { tail -30 "$LOGS/frontend.log"; fail "Frontend không chạy được. Log: $LOGS/frontend.log"; }

cleanup() {
  echo "\n${Y}Đang dừng HeartCare…${N}"
  for f in "$LOGS"/*.pid(N); do kill "$(cat "$f")" 2>/dev/null; rm -f "$f"; done
  exit 0
}
trap cleanup INT TERM HUP

cat <<MSG

${G}${B}══════════════════════════════════════════════════════
  HeartCare đang chạy:  http://localhost:5173
══════════════════════════════════════════════════════${N}
  Tài khoản mẫu (mật khẩu: ${B}Password@123${N})
   • Quản trị : admin@heartcare.vn
   • Lễ tân   : receptionist@heartcare.vn
   • Bác sĩ   : doctor.quan@heartcare.vn  /  doctor.lan@heartcare.vn
   • Bệnh nhân: patient.an@heartcare.vn
  Log: .run-logs/   •   ${B}Ctrl+C${N} hoặc đóng cửa sổ này để dừng.
MSG
open "http://localhost:5173/#/dang-nhap"
wait
