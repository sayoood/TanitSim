export const build='TaniWorld 0.118.0'
export function since(meta,minor){
 const v=/^TaniWorld (\d+)\.(\d+)(?:\.\d+)?$/.exec(meta?.build)
 return !!v&&(Number(v[1])>0||Number(v[2])>=minor)
}
