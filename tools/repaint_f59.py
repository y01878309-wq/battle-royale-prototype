# Repaint of the EMD F59PH model (models/f59.*) into the Egyptian 2476 livery -> models/egf59.bin + egf59_*.jpg.
# usage: python3 tools/repaint_f59.py   (needs Pillow + numpy). The fleet number is added in game as a decal (see DEFS.egf59.decals in models.js).
import numpy as np, struct, json, sys
from PIL import Image, ImageDraw, ImageFont
import os
SRC=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','models')
BLACK=(24,25,29); RED=(222,22,30); WHITE=(238,238,236)
def lum(a): return a[...,0]*.3+a[...,1]*.59+a[...,2]*.11
def make_tex(CAB_X=740, WEDGE_W=230, REAR_X=118):
    o=Image.open(f'{SRC}/f59_0.jpg').convert('RGB'); im=o.resize((1024,512),Image.LANCZOS); a=np.asarray(im).astype(np.float32)
    H,W=a.shape[:2]; yy,xx=np.mgrid[0:H,0:W]
    body=(yy>=222)&(yy<=458)&(xx>=52)&(xx<=1000)
    r,g,b=a[...,0],a[...,1],a[...,2]; mx=a.max(-1); mn=a.min(-1); sat=(mx-mn)/(mx+1e-6); L=lum(a)
    blue=(b>r+14)&(b>g+7)
    white=(sat<0.14)&(L>150)
    out=a.copy()
    # body: blue and white livery -> black, keeping panel/grille detail faintly
    m1=body&blue; out[m1]=BLACK
    m2=body&white; k=(L[m2]/255.0)[:,None]; out[m2]=np.array(BLACK)+ (1-k)*np.array([30,30,32])*0.9
    img=Image.fromarray(np.clip(out,0,255).astype(np.uint8)); d=ImageDraw.Draw(img,'RGBA')
    top,bot=452,228
    # red cab + nose (everything from CAB_X forward) except glass/detail greys
    cab=np.asarray(img).astype(np.float32); Lc=lum(cab)
    mask=body&(xx>=CAB_X)
    paint=mask&((Lc<95)&(np.abs(cab[...,0]-cab[...,2])<30)|(blue)|white)
    # keep window glass area as-is
    win=(xx>=758)&(xx<=868)&(yy>=338)&(yy<=392); paint&=~win
    cab[paint]=RED
    # rear end red
    rear=body&(xx<=REAR_X); pr=rear&((lum(cab)<95)|blue|white); cab[pr]=RED
    img=Image.fromarray(np.clip(cab,0,255).astype(np.uint8)); d=ImageDraw.Draw(img)
    d.rectangle([0,458,1023,511],fill=BLACK)                       # roof strip: plain black (was white sheet background)
    d.rectangle([186,300,262,350],fill=BLACK)                      # old fleet number on the long hood
    d.rectangle([CAB_X+8,296,CAB_X+150,336],fill=RED)             # old operator logo on the cab side
    # white wedge: vertical edge at the cab, diagonal falling to the rear along the bottom
    d.polygon([(CAB_X,top),(CAB_X,bot+26),(CAB_X-WEDGE_W,bot+26)],fill=WHITE)
    # rear small wedge
    d.polygon([(REAR_X,top),(REAR_X,bot+26),(REAR_X+95,bot+26)],fill=WHITE)
    # red band along the bottom: thick under the wedge, thin elsewhere
    d.rectangle([CAB_X-WEDGE_W-70,bot,CAB_X,bot+26],fill=RED)
    d.rectangle([REAR_X,bot,CAB_X,bot+9],fill=RED)
    d.rectangle([REAR_X,bot,REAR_X+165,bot+26],fill=RED)
    return img
def add_number(img,txt,mirror,tb=True):
    f=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',46)
    lay=Image.new('L',(200,70),0); d=ImageDraw.Draw(lay); bb=d.textbbox((0,0),txt,font=f); w=bb[2]-bb[0]
    d.text(((200-w)//2-bb[0],4),txt,font=f,fill=255)
    if tb: lay=lay.transpose(Image.FLIP_TOP_BOTTOM)           # the sheet is stored upside down
    if mirror: lay=lay.transpose(Image.FLIP_LEFT_RIGHT)
    out=img.copy(); out.paste(Image.new('RGB',lay.size,WHITE),(750,244),lay); return out

import json,struct,numpy as np,shutil,os
from PIL import Image

def build(outdir,name='egf59',**kw):
    os.makedirs(outdir,exist_ok=True)
    make_tex(**kw).save(f'{outdir}/{name}_0.jpg',quality=88,optimize=True)   # no number baked in: the game adds it as a decal (reads right on both sides)
    b=open(f'{SRC}/f59.bin','rb').read(); hl=struct.unpack('<I',b[:4])[0]; h=json.loads(b[4:4+hl]); off=4+hl; body=bytearray()
    for m in h['mats']:
        n,ni=m['n'],m['ni']; sz=n*12+n*12+n*8+ni*4; body+=b[off:off+sz]; off+=sz
        if m['name']=='Steel_Body': m['tex']=f'{name}_0.jpg'
        elif m['name']=='Blue': m['color']=[0.02,0.02,0.025,1.0]
        elif m['name']=='Front_Logo': m['tex']=None; m['color']=[0.03,0.03,0.035,1.0]   # Metrolink placard removed
        elif m['name']=='material': m['color']=[0.07,0.07,0.08,1.0]
        elif m.get('tex')=='f59_6.jpg': m['tex']=f'{name}_6.jpg'
        elif m.get('tex')=='f59_7.jpg': m['tex']=f'{name}_7.jpg'
    for s in ('6','7'): shutil.copy(f'{SRC}/f59_{s}.jpg',f'{outdir}/{name}_{s}.jpg')
    hb=json.dumps(h).encode()
    while (4+len(hb))%4: hb+=b' '
    open(f'{outdir}/{name}.bin','wb').write(struct.pack('<I',len(hb))+hb+bytes(body))
if __name__=='__main__': build(SRC)
