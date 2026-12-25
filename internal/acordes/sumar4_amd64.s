#include "textflag.h"

// func sumar4SSE(y, p, q, r, s *float32, n int, a, b, c, d float32)
TEXT ·sumar4SSE(SB), NOSPLIT, $0-64
	MOVQ  y+0(FP), DI
	MOVQ  p+8(FP), SI
	MOVQ  q+16(FP), R8
	MOVQ  r+24(FP), R9
	MOVQ  s+32(FP), R10
	MOVQ  n+40(FP), CX
	MOVSS a+48(FP), X0
	MOVSS b+52(FP), X1
	MOVSS c+56(FP), X2
	MOVSS d+60(FP), X3
	SHUFPS $0, X0, X0        // cada factor, repetido cuatro veces
	SHUFPS $0, X1, X1
	SHUFPS $0, X2, X2
	SHUFPS $0, X3, X3
	XORQ  AX, AX             // i = 0

ocho:                        // de a ocho números
	LEAQ  8(AX), DX
	CMPQ  DX, CX
	JGT   cuatro
	MOVUPS (SI)(AX*4), X4
	MOVUPS 16(SI)(AX*4), X5
	MULPS  X0, X4
	MULPS  X0, X5
	MOVUPS (R8)(AX*4), X6
	MOVUPS 16(R8)(AX*4), X7
	MULPS  X1, X6
	MULPS  X1, X7
	ADDPS  X6, X4
	ADDPS  X7, X5
	MOVUPS (R9)(AX*4), X8
	MOVUPS 16(R9)(AX*4), X9
	MULPS  X2, X8
	MULPS  X2, X9
	ADDPS  X8, X4
	ADDPS  X9, X5
	MOVUPS (R10)(AX*4), X10
	MOVUPS 16(R10)(AX*4), X11
	MULPS  X3, X10
	MULPS  X3, X11
	ADDPS  X10, X4
	ADDPS  X11, X5
	MOVUPS (DI)(AX*4), X12
	MOVUPS 16(DI)(AX*4), X13
	ADDPS  X12, X4
	ADDPS  X13, X5
	MOVUPS X4, (DI)(AX*4)
	MOVUPS X5, 16(DI)(AX*4)
	MOVQ   DX, AX
	JMP    ocho

cuatro:
	LEAQ  4(AX), DX
	CMPQ  DX, CX
	JGT   uno
	MOVUPS (SI)(AX*4), X4
	MULPS  X0, X4
	MOVUPS (R8)(AX*4), X6
	MULPS  X1, X6
	ADDPS  X6, X4
	MOVUPS (R9)(AX*4), X8
	MULPS  X2, X8
	ADDPS  X8, X4
	MOVUPS (R10)(AX*4), X10
	MULPS  X3, X10
	ADDPS  X10, X4
	MOVUPS (DI)(AX*4), X12
	ADDPS  X12, X4
	MOVUPS X4, (DI)(AX*4)
	MOVQ   DX, AX

uno:                         // los que sobran, de a uno
	CMPQ  AX, CX
	JGE   fin
	MOVSS (SI)(AX*4), X4
	MULSS X0, X4
	MOVSS (R8)(AX*4), X6
	MULSS X1, X6
	ADDSS X6, X4
	MOVSS (R9)(AX*4), X8
	MULSS X2, X8
	ADDSS X8, X4
	MOVSS (R10)(AX*4), X10
	MULSS X3, X10
	ADDSS X10, X4
	ADDSS (DI)(AX*4), X4
	MOVSS X4, (DI)(AX*4)
	INCQ  AX
	JMP   uno

fin:
	RET
