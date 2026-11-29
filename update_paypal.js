const fs = require("fs");
const file = "public/index.html";
let html = fs.readFileSync(file, "utf8");

const oldBtn = `onclick="finalizeSeal('DIRECT-VAULT-SEAL')">AUTHORIZE &amp; SEAL LOCKER NOW &raquo;</button>`;
const newBtn = `onclick="typeof isLiveHosting!=='undefined'&&isLiveHosting?renderPayPalCheckout():finalizeSeal('DIRECT-VAULT-SEAL')">AUTHORIZE &amp; SEAL LOCKER NOW &raquo;</button>`;

if (!html.includes(oldBtn)) {
  console.error("No se encontró el botón anterior.");
  process.exit(1);
}

html = html.split(oldBtn).join(newBtn);
fs.writeFileSync(file, html, "utf8");
console.log("Botón actualizado en modo live.");
