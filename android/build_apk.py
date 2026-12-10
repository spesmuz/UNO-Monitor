# UNO pulti APK yig'uvchi: AndroidManifest (binary XML), resources.arsc, zip, v2 imzo — Android SDK'siz.
import struct, zlib, hashlib, sys, os, datetime
from cryptography import x509
from cryptography.x509.oid import NameOID
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import rsa, padding

dex_path, icon_path, key_path, out_path, ver_code, ver_name = sys.argv[1:7]
PKG = 'uz.uno.pult'
ANDROID_NS = 'http://schemas.android.com/apk/res/android'

def pad4(b): return b + b'\0' * (-len(b) % 4)

def string_pool(strings, utf8=True):
    data = b''; offs = []
    for s in strings:
        offs.append(len(data))
        if utf8:
            e = s.encode('utf-8')
            def ln(n): return bytes([n]) if n < 0x80 else bytes([0x80 | (n >> 8), n & 0xff])
            data += ln(len(s)) + ln(len(e)) + e + b'\0'
        else:
            e = s.encode('utf-16-le')
            data += struct.pack('<H', len(s)) + e + b'\0\0'
    data = pad4(data)
    hdr = 28
    strings_start = hdr + 4 * len(strings)
    body = b''.join(struct.pack('<I', o) for o in offs) + data
    flags = 0x100 if utf8 else 0
    return struct.pack('<HHIIIIII', 0x0001, hdr, hdr + len(body), len(strings), 0, flags, strings_start, 0) + body

# ---------- AndroidManifest.xml ----------
T_REF, T_STR, T_DEC, T_HEX, T_BOOL = 0x01, 0x03, 0x10, 0x11, 0x12
ATTR_IDS = {'theme': 0x01010000, 'label': 0x01010001, 'icon': 0x01010002, 'name': 0x01010003, 'exported': 0x01010010,
            'configChanges': 0x0101001f, 'minSdkVersion': 0x0101020c, 'versionCode': 0x0101021b, 'versionName': 0x0101021c,
            'windowSoftInputMode': 0x0101022b, 'targetSdkVersion': 0x01010270, 'allowBackup': 0x01010280,
            'hardwareAccelerated': 0x010102d3, 'compileSdkVersion': 0x01010572}
ICON_ID = 0x7f010000
# (tag, [(android?, name, type, value)], children)
A = True
manifest = ('manifest', [(A, 'versionCode', T_DEC, int(ver_code)), (A, 'versionName', T_STR, ver_name), (A, 'compileSdkVersion', T_DEC, 34), (False, 'package', T_STR, PKG)], [
    ('uses-sdk', [(A, 'minSdkVersion', T_DEC, 24), (A, 'targetSdkVersion', T_DEC, 34)], []),
    ('uses-permission', [(A, 'name', T_STR, 'android.permission.INTERNET')], []),
    ('uses-permission', [(A, 'name', T_STR, 'android.permission.CAMERA')], []),
    ('uses-permission', [(A, 'name', T_STR, 'android.permission.RECORD_AUDIO')], []),
    ('uses-permission', [(A, 'name', T_STR, 'android.permission.MODIFY_AUDIO_SETTINGS')], []),
    ('uses-feature', [(A, 'name', T_STR, 'android.hardware.camera'), (False, 'required', T_BOOL, 0)], []),
    ('application', [(A, 'label', T_STR, 'UNO pulti'), (A, 'icon', T_REF, ICON_ID), (A, 'allowBackup', T_BOOL, 0),
                     (A, 'hardwareAccelerated', T_BOOL, 1), (A, 'theme', T_REF, 0x0103022e)], [
        ('activity', [(A, 'name', T_STR, PKG + '.MainActivity'), (A, 'exported', T_BOOL, 1),
                      (A, 'configChanges', T_HEX, 0x0da0), (A, 'windowSoftInputMode', T_HEX, 0x10)], [
            ('intent-filter', [], [
                ('action', [(A, 'name', T_STR, 'android.intent.action.MAIN')], []),
                ('category', [(A, 'name', T_STR, 'android.intent.category.LAUNCHER')], []),
            ]),
        ]),
    ]),
])
# uses-feature 'required' is an android attr too
manifest[2][5] = ('uses-feature', [(A, 'name', T_STR, 'android.hardware.camera'), (A, 'required', T_BOOL, 0)], [])
ATTR_IDS['required'] = 0x0101028e

# Collect strings: android attr names first (in id order of a resource map), then others
attr_names = []
def walk(n):
    for (isA, nm, t, v) in n[1]:
        if isA and nm not in attr_names: attr_names.append(nm)
    for c in n[2]: walk(c)
walk(manifest)
attr_names.sort(key=lambda x: ATTR_IDS[x])
strings = list(attr_names)
def si(s):
    if s not in strings: strings.append(s)
    return strings.index(s)
si('android'); si(ANDROID_NS)
def collect(n):
    si(n[0])
    for (isA, nm, t, v) in n[1]:
        si(nm)
        if t == T_STR: si(v)
    for c in n[2]: collect(c)
collect(manifest)

NONE = 0xffffffff
chunks = []
chunks.append(struct.pack('<HHIIIII', 0x0100, 16, 24, 1, NONE, si('android'), si(ANDROID_NS)))
def emit(n, line=[1]):
    attrs = []
    for (isA, nm, t, v) in sorted(n[1], key=lambda a: (ATTR_IDS.get(a[1], 0x7fffffff) if a[0] else 0x7fffffff)):
        ns = si(ANDROID_NS) if isA else NONE
        if t == T_STR:
            raw, data = si(v), si(v)
        elif t == T_BOOL:
            raw, data = NONE, (0xffffffff if v else 0)
        else:
            raw, data = NONE, v
        attrs.append(struct.pack('<IIIHBBI', ns, si(nm), raw, 8, 0, t, data))
    line[0] += 1
    body = struct.pack('<IIHHHHHH', NONE, si(n[0]), 20, 20, len(attrs), 0, 0, 0) + b''.join(attrs)
    chunks.append(struct.pack('<HHIII', 0x0102, 16, 16 + len(body), line[0], NONE) + body)
    for c in n[2]: emit(c)
    line[0] += 1
    chunks.append(struct.pack('<HHIIIII', 0x0103, 16, 24, line[0], NONE, NONE, si(n[0])))
emit(manifest)
chunks.append(struct.pack('<HHIIIII', 0x0101, 16, 24, 99, NONE, si('android'), si(ANDROID_NS)))
pool = string_pool(strings, utf8=True)
resmap = struct.pack('<HHI', 0x0180, 8, 8 + 4 * len(attr_names)) + b''.join(struct.pack('<I', ATTR_IDS[n]) for n in attr_names)
body = pool + resmap + b''.join(chunks)
axml = struct.pack('<HHI', 0x0003, 8, 8 + len(body)) + body

# ---------- resources.arsc (bitta rasm: drawable/icon) ----------
ICON_FILE = 'res/drawable/icon.png'
gpool = string_pool([ICON_FILE], utf8=True)
tpool = string_pool(['drawable'], utf8=False)
kpool = string_pool(['icon'], utf8=False)
spec = struct.pack('<HHIBBHI', 0x0202, 16, 16 + 4, 1, 0, 0, 1) + struct.pack('<I', 0)
config = struct.pack('<I', 64) + b'\0' * 60
type_hdr = 8 + 1 + 1 + 2 + 4 + 4 + 64
entries = struct.pack('<HHI', 8, 0, 0) + struct.pack('<HBBI', 8, 0, T_STR, 0)
tbody_head = struct.pack('<BBHII', 1, 0, 0, 1, type_hdr + 4) + config
tchunk = struct.pack('<HHI', 0x0201, type_hdr, type_hdr + 4 + len(entries)) + tbody_head + struct.pack('<I', 0) + entries
name16 = PKG.encode('utf-16-le').ljust(256, b'\0')
PKG_HDR = 288
pkg_body_after_hdr = tpool + kpool + spec + tchunk
pkg = struct.pack('<HHII', 0x0200, PKG_HDR, PKG_HDR + len(pkg_body_after_hdr), 0x7f) + name16 + \
      struct.pack('<IIIII', PKG_HDR, 1, PKG_HDR + len(tpool), 1, 0) + pkg_body_after_hdr
assert len(pkg) == PKG_HDR + len(pkg_body_after_hdr)
arsc_body = gpool + pkg
arsc = struct.pack('<HHII', 0x0002, 12, 12 + len(arsc_body), 1) + arsc_body

# ---------- zip (resources.arsc siqilmagan va 4 baytga tekislangan) ----------
files = [('AndroidManifest.xml', axml, True), ('classes.dex', open(dex_path, 'rb').read(), True),
         ('resources.arsc', arsc, False), (ICON_FILE, open(icon_path, 'rb').read(), False)]
out = b''; cd = b''
DOS_TIME, DOS_DATE = 0, (2026 - 1980) << 9 | 1 << 5 | 1
for name, data, deflate in files:
    nb = name.encode()
    crc = zlib.crc32(data) & 0xffffffff
    if deflate:
        c = zlib.compressobj(9, zlib.DEFLATED, -15); comp = c.compress(data) + c.flush(); method = 8
    else:
        comp = data; method = 0
    off = len(out)
    extra = b''
    if not deflate:
        extra = b'\0' * (-(off + 30 + len(nb)) % 4)
    out += struct.pack('<IHHHHHIIIHH', 0x04034b50, 20, 0x0800, method, DOS_TIME, DOS_DATE, crc, len(comp), len(data), len(nb), len(extra)) + nb + extra + comp
    cd += struct.pack('<IHHHHHHIIIHHHHHII', 0x02014b50, 20, 20, 0x0800, method, DOS_TIME, DOS_DATE, crc, len(comp), len(data), len(nb), 0, 0, 0, 0, 0, off) + nb
cd_off = len(out)
eocd = struct.pack('<IHHHHIIH', 0x06054b50, 0, 0, len(files), len(files), len(cd), cd_off, 0)

# ---------- APK Signature Scheme v2 ----------
if os.path.exists(key_path):
    key = serialization.load_pem_private_key(open(key_path, 'rb').read(), None)
else:
    key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    open(key_path, 'wb').write(key.private_bytes(serialization.Encoding.PEM, serialization.PrivateFormat.PKCS8, serialization.NoEncryption()))
subj = x509.Name([x509.NameAttribute(NameOID.COMMON_NAME, 'UNO pulti'), x509.NameAttribute(NameOID.ORGANIZATION_NAME, 'UNO')])
cert_path = key_path + '.crt'
if os.path.exists(cert_path):
    cert = x509.load_pem_x509_certificate(open(cert_path, 'rb').read())
else:
    cert = (x509.CertificateBuilder().subject_name(subj).issuer_name(subj).public_key(key.public_key())
            .serial_number(x509.random_serial_number()).not_valid_before(datetime.datetime(2026, 1, 1))
            .not_valid_after(datetime.datetime(2076, 1, 1)).sign(key, hashes.SHA256()))
    open(cert_path, 'wb').write(cert.public_bytes(serialization.Encoding.PEM))
cert_der = cert.public_bytes(serialization.Encoding.DER)
pub_der = key.public_key().public_bytes(serialization.Encoding.DER, serialization.PublicFormat.SubjectPublicKeyInfo)

def lp(b): return struct.pack('<I', len(b)) + b
def chunked(sections):
    ds = []
    for s in sections:
        for i in range(0, len(s), 1 << 20):
            ch = s[i:i + (1 << 20)]
            ds.append(hashlib.sha256(b'\xa5' + struct.pack('<I', len(ch)) + ch).digest())
    return hashlib.sha256(b'\x5a' + struct.pack('<I', len(ds)) + b''.join(ds)).digest()
digest = chunked([out, cd, eocd])
ALG = 0x0103
signed_data = lp(lp(struct.pack('<I', ALG) + lp(digest))) + lp(lp(cert_der)) + lp(b'')
sig = key.sign(signed_data, padding.PKCS1v15(), hashes.SHA256())
signer = lp(signed_data) + lp(lp(struct.pack('<I', ALG) + lp(sig))) + lp(pub_der)
v2 = lp(lp(signer))
pair = struct.pack('<QI', 4 + len(v2), 0x7109871a) + v2
blk_size = len(pair) + 8 + 16
block = struct.pack('<Q', blk_size) + pair + struct.pack('<Q', blk_size) + b'APK Sig Block 42'
new_cd_off = cd_off + len(block)
eocd2 = eocd[:16] + struct.pack('<I', new_cd_off) + eocd[20:]
open(out_path, 'wb').write(out + block + cd + eocd2)
print('ok', out_path, len(out + block + cd + eocd2))
