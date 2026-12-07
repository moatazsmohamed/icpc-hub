import shell from './shell.js';
import landing from './landing.js';
import login from './login.js';
import problembank from './problembank.js';
import coach from './coach.js';
import profile from './profile.js';
import live from './live.js';
import solve from './solve.js';
import data from './data.js';
import admin from './admin.js';

// كل القاموس: المفتاح هو النص العربي الأصلي كما هو في الكود، والقيمة الإنجليزي.
export const EN_DICT = Object.assign({}, shell, landing, login, problembank, coach, profile, live, solve, data, admin);
