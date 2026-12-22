"""Assemble a review GIF from exported sprites with the supplied clip timings."""
from zipfile import ZipFile
from PIL import Image,ImageDraw
from io import BytesIO
import json
with ZipFile('evidence/R04.zip') as z:
    atlas=Image.open(BytesIO(z.read('sprite128.png'))).convert('RGBA')
    meta=json.loads(z.read('asset.json'))
    frames=[];durations=[]
    for j,action in enumerate(meta['actions']):
        for index in range(8):
            out=Image.new('RGB',(512,158),'#1b1a26')
            draw=ImageDraw.Draw(out);draw.text((14,8),'M00  /  '+action+'    '+str(index+1)+' of 8',fill='#c4b1ff')
            for d in range(4):
                x=index*128;y=(4*j+d)*128
                cell=atlas.crop((x,y,x+128,y+128))
                out.paste(cell,(d*128,24),cell)
            frames.append(out);durations.append(meta['frameMs'][j])
    frames[0].save('evidence/sentinel.gif',save_all=True,append_images=frames[1:],duration=durations,loop=0,disposal=2)
