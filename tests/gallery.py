from PIL import Image,ImageDraw,ImageFont
from pathlib import Path
names='sword axe knife staff helm shield chestplate wall arch roof chapel coffer bench barrel lamp rock tree sentinel'.split()
def assemble(folder,out,names,cols,width,height):
    grid=Image.new("RGB",(cols*width,((len(names)+cols-1)//cols)*(height+38)),'#15191e')
    pen=ImageDraw.Draw(grid)
    font=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',17)
    for i,n in enumerate(names):
        im=Image.open(Path(folder)/(n+'.png')).convert('RGBA')
        im.thumbnail((width-3,height-3))
        x,y=i%cols*width,i//cols*(height+38)
        grid.paste(im,(x+(width-im.width)//2,y+(height-im.height)//2),im)
        pen.text((x+16,y+height+6),n.upper(),font=font,fill='#efb575')
    grid.save('m02/'+out+'.jpg',quality=94)
if __name__=='__main__':
    assemble('m02/godot','gallery',names,3,480,480)
