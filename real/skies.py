"""One wide sky per look, painted once by the local picture model (paint.py) and shared by all filmed streets. looks.py fits its colours to the painted pictures of the street.
python skies.py texts | paint <folder>   ->  <folder>/<look>.png: once around the car (left end meets right end), from the horizon (bottom) to 55 degrees"""
import sys, os, json, numpy as np, cv2
ALL=dict(evening='evening sky after sunset, thin long clouds lit from below, soft orange and yellow near the horizon, pale pink and grey blue higher up',
 night='black night sky over a small town, almost no stars, very faint warm haze near the bottom',
 rain='heavy grey rain clouds, layered and torn, darker undersides, a paler strip near the bottom, no sun',
 snow='evenly overcast pale white winter sky, very soft light grey cloud structure, no sun',
 sun='deep blue summer sky with a few small white fair weather clouds, paler blue near the bottom, no sun visible',
 autumn='bright autumn sky, large soft white clouds with pale blue gaps, creamy light near the bottom, no sun visible')
if __name__=='__main__':
    from paint import texts, Painter
    if sys.argv[1]=='texts': texts({'sky-'+k:f'Very wide panoramic photograph of nothing but the sky: {v}. The whole picture is sky from edge to edge. No land, no trees, no buildings, no birds, no text. Natural colours, taken with a good camera, sharp clouds.' for k,v in ALL.items()})
    else:
        out=sys.argv[2]; os.makedirs(out,exist_ok=True); P=Painter()
        for k in ALL:
            if os.path.exists(f'{out}/{k}.png'): continue
            two=[np.array(P.paint(None,'sky-'+k,2048,640,seed=s)).astype(np.float32) for s in (3,8)]; z=256; f=np.linspace(0,1,z)[None,:,None]; f=f*f*(3-2*f); a,b=two; q=np.concatenate([b[:,-z:]*(1-f)+a[:,:z]*f,a[:,z:-z],a[:,-z:]*(1-f)+b[:,:z]*f,b[:,z:-z]],1); cv2.imwrite(f'{out}/{k}.png',cv2.cvtColor(q.round().astype(np.uint8),cv2.COLOR_RGB2BGR)); print(k,q.shape,flush=True)
        json.dump(dict(looks=list(ALL)),open(out+'/ready.json','w'))
