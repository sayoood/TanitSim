// C1 native FP32 ViT-L, B=4, 1920 image tokens, five prefixes, 16x64.
// Pair both halves in the same lane. The original PyTorch graph rounds
// products and sums separately. Preserve that order, including LoRA scale.
__device__ __forceinline__ float update(float x, float delta) {
    return __fadd_rn(x, __fmul_rn(delta, 0.03125f));
}
__device__ __forceinline__ float rotate(float a, float b, float c, float s) {
    return __fadd_rn(__fmul_rn(a, c), __fmul_rn(b, s));
}
extern "C" __global__ void rotary(const float *q, const float *dq, const float *k,
                                const float *v, const float *dv,
                                const float *cs, const float *sn,
                                float *qo, float *ko, float *vo) {
    const unsigned i = blockIdx.x * blockDim.x + threadIdx.x;
    if (i >= 4u*1925*16*32) return;
    const unsigned channel = i % 32, head = i / 32 % 16;
    const unsigned token = i / 512 % 1925, camera = i / (512*1925);
    const unsigned src = (i / 32)*64 + channel;
    const unsigned out = ((camera*16 + head)*1925 + token)*64 + channel;
    const float qa = update(q[src],dq[src]), qb = update(q[src+32],dq[src+32]);
    const float ka = k[src], kb = k[src+32];
    vo[src] = update(v[src],dv[src]);
    vo[src+32] = update(v[src+32],dv[src+32]);
    if (token < 5) {
        qo[out] = qa; qo[out+32] = qb;
        ko[out] = ka; ko[out+32] = kb;
    } else {
        const unsigned p = (token-5)*64 + channel;
        qo[out] = rotate(qa,-qb,cs[p],sn[p]);
        qo[out+32] = rotate(qb,qa,cs[p+32],sn[p+32]);
        ko[out] = rotate(ka,-kb,cs[p],sn[p]);
        ko[out+32] = rotate(kb,ka,cs[p+32],sn[p+32]);
    }
}
extern "C" __global__ void residual(const float *x, const float *gamma, const float *branch, float *out) {
    const unsigned i = blockIdx.x * blockDim.x + threadIdx.x;
    if (i < 4u*1925*1024)
        out[i] = __fadd_rn(x[i], __fmul_rn(gamma[i%1024],branch[i]));
}
