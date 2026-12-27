"""Makes the pictures in designs/img from the originals in media/, which are never changed. Run from the project folder."""
import cv2, numpy as np
M, O, W = "media/", "designs/img/", "media/WhatsApp Image 2026-12-27 at "
NAVY = np.array([58, 22, 6], np.float32)  # BGR of #06163A
read = lambda p: cv2.imdecode(np.fromfile(p, np.uint8), cv2.IMREAD_COLOR)
def save(name, im, q=82):
    ok, b = cv2.imencode(".webp", np.clip(im, 0, 255).astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, q]); b.tofile(O + name + ".webp")
def fit(im, w): return cv2.resize(im, (w, round(im.shape[0] * w / im.shape[1])), interpolation=cv2.INTER_AREA)
def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)

def lit(name, src, box, table, cloth, base, gain=1.55):
    """A trophy photographed against the light: brighter, black turned to navy, and the bedsheet hidden: all of it below `table`,
    and beside the base (half as wide as `base`, centred) below `cloth`."""
    im = read(src).astype(np.float32); x0, y0, x1, y1 = box
    if name == "mvp":  # someone is reflected in the ball
        soft = cv2.GaussianBlur(im, (0, 0), 38) * np.array([.55, .62, .7])
        yy, xx = np.mgrid[:im.shape[0], :im.shape[1]]
        m = 1 - smooth(.8, 1.12, np.sqrt(((xx - 540) / 235) ** 2 + ((yy - 765) / 185) ** 2))
        m = m[..., None]; im = im * (1 - m) + soft * m
    im = 255 * (im / 255) ** .72 * gain / 1.35
    yy, xx = np.mgrid[:im.shape[0], :im.shape[1]]
    fade = smooth(table, table + 130, yy)
    im *= (1 - fade[..., None] * .96)
    side = smooth(cloth - 50, cloth + 30, yy) * smooth(base - 10, base + 45, np.abs(xx - 450))
    im *= (1 - .93 * side)[..., None]
    edge = smooth(.72, 1.0, np.abs(xx - im.shape[1] / 2) / (im.shape[1] / 2)); im *= (1 - .85 * edge)[..., None]
    im = 255 - (255 - np.clip(im, 0, 255)) * (255 - NAVY) / 255
    save(name, fit(im[y0:y1, x0:x1], 640))

def cut(name, src, rect, sure, angle=0, silver=False):
    """Cuts an object out of a busy photo and puts it on navy with a warm light behind it."""
    im = read(src); mask = np.zeros(im.shape[:2], np.uint8); x, y, w, h = rect
    mask[:] = cv2.GC_BGD; mask[y:y + h, x:x + w] = cv2.GC_PR_BGD
    for kind, p in sure:
        v = cv2.GC_FGD if kind == "+" else cv2.GC_PR_FGD if kind == "?" else cv2.GC_BGD
        if isinstance(p, tuple): cv2.ellipse(mask, (p[0], p[1]), (p[2], p[3]), p[4], 0, 360, int(v), -1)
        else: cv2.fillPoly(mask, [np.array(p, np.int32)], int(v))
    cv2.grabCut(im, mask, None, np.zeros((1, 65)), np.zeros((1, 65)), 6, cv2.GC_INIT_WITH_MASK)
    a = np.isin(mask, (1, 3)).astype(np.uint8)
    n, lab, st, _ = cv2.connectedComponentsWithStats(a); a = (lab == 1 + st[1:, 4].argmax()).astype(np.uint8)
    a = cv2.GaussianBlur(cv2.erode(a, np.ones((3, 3))).astype(np.float32), (0, 0), 1.2)
    rgba = np.dstack([im.astype(np.float32), a * 255])
    if name == "winner":  # a vase hid the left handle, so it is the right one mirrored; the axis is x = 358
        flip = np.zeros_like(rgba); flip[:, :716] = rgba[:, 1:717][:, ::-1][:, :716]
        rgba[260:766, :252] = flip[260:766, :252]
    if angle:
        R = cv2.getRotationMatrix2D((x + w / 2, y + h / 2), angle, 1); rgba = cv2.warpAffine(rgba, R, (im.shape[1], im.shape[0]))
    ys, xs = np.where(rgba[..., 3] > 40); obj = rgba[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
    H, Wd = 1000, 640; s = min(H * .8 / obj.shape[0], Wd * .84 / obj.shape[1]); obj = cv2.resize(obj, None, fx=s, fy=s, interpolation=cv2.INTER_AREA)
    yy, xx = np.mgrid[:H, :Wd]; g = np.exp(-(((xx - 320) / 230) ** 2 + ((yy - 520) / 300) ** 2))[..., None]
    g = g * (smooth(0, 150, xx) * smooth(0, 150, 639 - xx) * smooth(0, 150, yy) * smooth(0, 150, 999 - yy))[..., None]
    bg = NAVY + g * np.array([70, 150, 215], np.float32)
    top, left = (H - obj.shape[0]) // 2, (Wd - obj.shape[1]) // 2; al = obj[..., 3:] / 255
    area = bg[top:top + obj.shape[0], left:left + obj.shape[1]]
    area[:] = area * (1 - al) + np.clip(obj[..., :3] * 1.12, 0, 255) * al
    save(name, bg)

lit("mvp", W + "9.31.53 PM.jpeg", (0, 280, 899, 1520), 1380, 1140, 350)
lit("playmaker", W + "9.31.53 PM1.jpeg", (0, 60, 899, 1465), 1330, 1190, 235)
lit("golden-boot", W + "9.31.54 PM2.jpeg", (0, 180, 899, 1500), 1330, 1125, 215)
lit("golden-glove", W + "9.31.54 PM3.jpeg", (0, 60, 899, 1480), 1330, 1130, 250)
lit("runner-up", W + "9.31.55 PM5.jpeg", (0, 0, 899, 1500), 1380, 1165, 205)
lit("defender", M + "n4.jpeg", (0, 160, 899, 1480), 1370, 1075, 250)
cut("winner", W + "9.30.41 PM.jpeg", (95, 0, 590, 1255), [
    ("+", (365, 560, 105, 150, 0)), ("+", (362, 385, 125, 50, 0)), ("+", (372, 250, 60, 60, 0)), ("+", (372, 45, 40, 45, 0)), ("+", (355, 830, 80, 60, 0)), ("+", (352, 925, 112, 75, 0)),
    ("+", [(240, 960), (470, 960), (490, 1090), (345, 1190), (220, 1080)]),
    ("?", [(105, 270), (180, 265), (235, 480), (260, 700), (170, 620), (165, 430)]), ("?", [(480, 470), (560, 340), (670, 330), (670, 420), (590, 440), (575, 660), (440, 755)]),
    ("-", [(500, 0), (720, 0), (720, 320), (560, 320), (505, 380)]), ("-", [(0, 0), (290, 0), (300, 190), (230, 330), (0, 250)]), ("-", [(40, 335), (138, 335), (172, 420), (165, 480), (150, 540), (150, 610), (200, 690), (40, 700)]), ("-", [(178, 330), (215, 300), (226, 420), (205, 440)]), ("-", [(462, 768), (720, 768), (720, 900), (505, 900), (478, 850)]), ("-", [(520, 700), (720, 640), (720, 1280), (520, 1280)])])
cut("motm", W + "9.30.43 am.jpeg", (45, 460, 545, 535), [("+", (298, 735, 225, 225, 0)), ("?", [(415, 500), (460, 468), (580, 585), (540, 640)]), ("-", [(465, 520), (485, 505), (548, 570), (535, 585)])], angle=38)
save("stadium", fit(read(W + "9.01.51 PM.jpeg"), 756), 80)
for name, src in dict([("khela-hobe", M + "WhatsApp Image 1.jpeg"), ("np-oh-yeah", W + "9.21.13 PM.jpeg"), ("inter-mommy", W + "9.21.14 PM.jpeg"), ("gooners", W + "9.21.15 P.jpeg"), ("comeback-11", W + "9.21.15 PM.jpeg"), ("revengers", M + "new2.jpeg")]).items():
    im = read(src); save(name, fit(im, min(900, im.shape[1])))
save("trophies", fit(read(W + "9.30.42 PM.jpeg"), 1000)); save("medals", fit(read(W + "9.30.43 PM.jpeg"), 700))

c = cv2.imdecode(np.fromfile("public/brand/crest.webp", np.uint8), cv2.IMREAD_COLOR).astype(np.float32)  # gold kept, maroon cloth removed
b, g, r = cv2.split(c); a = np.maximum(smooth(38, 95, g), smooth(120, 175, r) * .95)
ok, out = cv2.imencode(".webp", np.dstack([c, a * 255]).astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, 88]); out.tofile(O + "crest.webp")
