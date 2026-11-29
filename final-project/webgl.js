
window.add = (a,b) => a.map((v,i) => v + b[i]);
window.subtract = (a,b) => a.map((v,i) => v - b[i]);
window.dot = (a,b) => a.reduce((acc,v,i) => acc + v*b[i], 0);
window.normalize = v => { let s = Math.sqrt(window.dot(v,v)); return v.map(x => x/s); };
window.cross = (a,b) => [ a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0] ];

window.identity = () => [1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1];
window.move  = (x,y,z) => [1,0,0,0, 0,1,0,0, 0,0,1,0, x,y,z,1];
window.scale = (x,y,z) => [x,0,0,0, 0,y,0,0, 0,0,z,0, 0,0,0,1];
window.turnX = a => [1,0,0,0, 0,Math.cos(a),Math.sin(a),0, 0,-Math.sin(a),Math.cos(a),0, 0,0,0,1];
window.turnY = a => [Math.cos(a),0,-Math.sin(a),0, 0,1,0,0, Math.sin(a),0,Math.cos(a),0, 0,0,0,1];
window.turnZ = a => [Math.cos(a),Math.sin(a),0,0, -Math.sin(a),Math.cos(a),0,0, 0,0,1,0, 0,0,0,1];
window.perspective = (x,y,z) => [1,0,0,x, 0,1,0,y??x, 0,0,1,z??x, 0,0,0,1];

window.mxm = (a,b) => {
   let c = new Float32Array(16);
   for (let i=0; i<4; i++) for (let j=0; j<4; j++) for (let k=0; k<4; k++)
      c[i+j*4] += a[i+k*4] * b[k+j*4];
   return c;
};

window.inverse = src => src; // Simplified

window.transformMesh = (mesh, matrix) => {
   let result = [];
   let d = mesh.data;
   for (let i = 0; i < d.length; i += 8) {
      let p = mxm(matrix, [d[i], d[i+1], d[i+2], 1]);
      let n = mxm(matrix, [d[i+3], d[i+4], d[i+5], 0]);
      result.push(p[0], p[1], p[2], n[0], n[1], n[2], d[i+6], d[i+7]);
   }
   return { data: new Float32Array(result) };
};

window.glueMeshes = (a, b) => {
   let d = new Float32Array(a.data.length + b.data.length);
   d.set(a.data);
   d.set(b.data, a.data.length);
   return { data: d };
};

window.createSquare = () => {
   let V = [];
   let N = [0,0,1];
   V.push(-1,-1,0, ...N, 0,0); V.push( 1,-1,0, ...N, 1,0); V.push(-1, 1,0, ...N, 0,1);
   V.push( 1,-1,0, ...N, 1,0); V.push( 1, 1,0, ...N, 1,1); V.push(-1, 1,0, ...N, 0,1);
   return { data: new Float32Array(V) };
};

window.createUnitCube = () => {
   let sq = createSquare();
   let mesh = transformMesh(sq, move(0,0,1));
   mesh = glueMeshes(mesh, transformMesh(sq, mxm(move(0,0,-1), turnY(Math.PI))));
   mesh = glueMeshes(mesh, transformMesh(sq, mxm(move(-1,0,0), turnY(-Math.PI/2))));
   mesh = glueMeshes(mesh, transformMesh(sq, mxm(move(1,0,0),  turnY(Math.PI/2))));
   mesh = glueMeshes(mesh, transformMesh(sq, mxm(move(0,1,0),  turnX(-Math.PI/2))));
   mesh = glueMeshes(mesh, transformMesh(sq, mxm(move(0,-1,0), turnX(Math.PI/2))));
   return mesh;
};

window.hsv2rgb = (h, s, v) => {
    let f= (n,k=(n+h*6)%6) => v - v*s*Math.max(Math.min(k,4-k,1), 0);
    return [f(5), f(3), f(1)];
}


// 2. ENGINE CORE

const gl_start = (canvas, scene) => {
   let gl = canvas.getContext('webgl2');
   if (!gl) return;
   window.gl = gl;

   let createShader = (type, src) => {
       let s = gl.createShader(type);
       gl.shaderSource(s, src);
       gl.compileShader(s);
       if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(s));
       return s;
   }
   
   let prog = gl.createProgram();
   gl.attachShader(prog, createShader(gl.VERTEX_SHADER, scene.vertexShader));
   gl.attachShader(prog, createShader(gl.FRAGMENT_SHADER, scene.fragmentShader));
   gl.linkProgram(prog);
   gl.useProgram(prog);
   window.program = prog;

   window.setUniform = (type, name, ...args) => {
       let loc = gl.getUniformLocation(prog, name);
       if (!loc) return;
       if (type === 'Matrix4fv') gl.uniformMatrix4fv(loc, false, args[1]);
       else if (type === '1f') gl.uniform1f(loc, args[0]);
       else if (type === '1i') gl.uniform1i(loc, args[0]);
       else if (type === '3fv') gl.uniform3fv(loc, args[0]);
   };

   window.drawMesh = (mesh) => {
       if (!mesh.buf) {
           mesh.buf = gl.createBuffer();
           gl.bindBuffer(gl.ARRAY_BUFFER, mesh.buf);
           gl.bufferData(gl.ARRAY_BUFFER, mesh.data, gl.STATIC_DRAW);
       }
       gl.bindBuffer(gl.ARRAY_BUFFER, mesh.buf);
       
       let stride = 32;
       
       let aPos = gl.getAttribLocation(prog, 'aPos');
       if(aPos!=-1) { gl.vertexAttribPointer(aPos, 3, gl.FLOAT, false, stride, 0); gl.enableVertexAttribArray(aPos); }
       
       let aNor = gl.getAttribLocation(prog, 'aNor');
       if(aNor!=-1) { gl.vertexAttribPointer(aNor, 3, gl.FLOAT, false, stride, 12); gl.enableVertexAttribArray(aNor); }
       
       let aUV = gl.getAttribLocation(prog, 'aUV');
       if(aUV!=-1) { gl.vertexAttribPointer(aUV, 2, gl.FLOAT, false, stride, 24); gl.enableVertexAttribArray(aUV); }
       
       gl.enable(gl.DEPTH_TEST);
       gl.drawArrays(gl.TRIANGLES, 0, mesh.data.length / 8);
   };

   let loop = () => {
       if (canvas.width !== canvas.clientWidth || canvas.height !== canvas.clientHeight) {
           canvas.width = canvas.clientWidth;
           canvas.height = canvas.clientHeight;
           gl.viewport(0, 0, canvas.width, canvas.height);
       }
       scene.update();
       requestAnimationFrame(loop);
   };
   loop();
};

function Matrix() {
   let stack = [ identity() ];
   let top = 0;
   this.push = () => { stack[top+1] = stack[top].slice(); top++; return this; }
   this.pop  = () => { if(top>0) top--; return this; }
   this.get  = () => stack[top];
   this.identity= () => { stack[top] = identity(); return this; }
   this.move    = (x,y,z) => { stack[top] = mxm(stack[top], move(x,y,z)); return this; }
   this.scale   = (x,y,z) => { stack[top] = mxm(stack[top], scale(x,y,z)); return this; }
   this.rotateY = a       => { stack[top] = mxm(stack[top], turnY(a));    return this; }
   this.rotateX = a       => { stack[top] = mxm(stack[top], turnX(a));    return this; }
}