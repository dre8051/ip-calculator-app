const express = require('express');
const path = require('path');
const { Address6 } = require('ip-address'); // Keep for IPv6

const app = express();
const port = 3000;

app.use(express.json());
app.use(express.static(path.join(__dirname)));

// --- Manual IPv4 Calculation Logic ---
function ipToLong(ip) {
    return ip.split('.').reduce((acc, octet) => (acc << 8) + parseInt(octet, 10), 0) >>> 0;
}

function longToIp(long) {
    return [ (long >>> 24), (long >>> 16) & 255, (long >>> 8) & 255, long & 255 ].join('.');
}

function cidrToMask(cidr) {
    return (0xFFFFFFFF << (32 - cidr)) >>> 0;
}
// -------------------------------------

app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});

app.post('/calculate', (req, res) => {
  const { ip, mask } = req.body;

  try {
    let result = {};
    if (ip.includes(':')) { // IPv6 still uses the library
      const prefix = mask.replace('/', ''); // Handles both '64' and '/64'
      const address = new Address6(`${ip}/${prefix}`);
      result = {
        range: `${address.startAddress().correctForm()} - ${address.endAddress().correctForm()}`
      };
    } else { // IPv4 uses our robust manual logic
      let maskLong;
      if (mask.includes('.')) {
        maskLong = ipToLong(mask);
      } else {
        const prefix = mask.replace('/', '');
        const cidr = parseInt(prefix, 10);
        if (isNaN(cidr) || cidr < 0 || cidr > 32) {
          throw new Error('Invalid CIDR prefix');
        }
        maskLong = cidrToMask(cidr);
      }

      const ipLong = ipToLong(ip);
      const networkLong = ipLong & maskLong;
      const broadcastLong = networkLong | (~maskLong >>> 0);

      // For /31 and /32, the usable range is the same as the full range
      if (broadcastLong - networkLong < 2) {
        result = {
            range: `${longToIp(networkLong)} - ${longToIp(broadcastLong)}`
        };
      } else {
        const usableStartLong = networkLong + 1;
        const usableEndLong = broadcastLong - 1;
        result = {
            range: `${longToIp(usableStartLong)} - ${longToIp(usableEndLong)}`
        };
      }
    }
    res.json(result);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

app.listen(port, () => {
  console.log(`IP calculator app listening at http://localhost:${port}`);
});