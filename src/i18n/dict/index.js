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
import reset from './reset.js';
import community from './community.js';
import submissions from './submissions.js';
import start from './start.js';
import legal from './legal.js';
import people from './people.js';
import reviews from './reviews.js';
import practice from './practice.js';
import path from './path.js';
import postmortem from './postmortem.js';
import cfpostmortem from './cfpostmortem.js';
import teamtraining from './teamtraining.js';
import duel from './duel.js';
import numbers from './numbers.js';
import skillmap from './skillmap.js';
import spacedReview from './spacedReview.js';

// كل القاموس: المفتاح هو النص العربي الأصلي كما هو في الكود، والقيمة الإنجليزي.
export const EN_DICT = Object.assign({}, admin, cfpostmortem, coach, community, data, duel, landing, legal, live, login, numbers, path, people, postmortem, practice, problembank, profile, reset, reviews, shell, skillmap, solve, spacedReview, start, submissions, teamtraining);
