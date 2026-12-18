// 큰글씨 모드: 화면이 그려지기 전에 먼저 켬 (깜빡임 없게)
try { if (localStorage.getItem('jk-big') === '1') document.documentElement.classList.add('big'); } catch (e) { /* 저장 불가한 브라우저 */ }
