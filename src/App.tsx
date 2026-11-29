import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Activity, Apple, CalendarDays, Check, CheckCircle2, ChevronDown, ChevronRight, Clock3, Download, Dumbbell, Info, Languages, Moon, Printer, Search, Sun, Target, TrendingUp, ShoppingCart, RotateCcw } from 'lucide-react';
import { useRef } from 'react';
import { allExercises, programWeeks, dayForDate, weekStartKey, warmup, type Exercise, type TrainingDay, type TrainingDay as Day } from './program';
import { cacheAllExerciseMedia, exerciseMedia, exerciseDemoNotes, exerciseGifCredits } from './exercise-media';
import { cueFor } from './catalog';
import { attendanceDb, attendanceId, requestPersistentAttendanceStorage, type AttendanceRecord } from './attendance';
import { toDari } from './dari';

type Screen = 'today' | 'week' | 'exercises' | 'progress' | 'nutrition' | 'groceries';
type Theme = 'dark' | 'light';
type Language = 'en' | 'fa-AF';
const originalText=new WeakMap<Text,string>();
const translatedText=new WeakMap<Text,string>();
const originalAttributes=new WeakMap<Element,Record<string,{original:string;translated:string}>>();
const screenFromHash = (hash:string):Screen => {
 const screen=hash.replace(/^#/,'');
 return screen==='week'||screen==='exercises'||screen==='progress'||screen==='nutrition'||screen==='groceries'?screen:'today';
};
const dayKeys = ['sat','sun','mon','tue','wed','thu','fri'];
const scheduledDays = ['sat','mon','wed'];
const dose = (exercise:Exercise) => `${exercise.sets} × ${exercise.min === exercise.max ? exercise.min : `${exercise.min}–${exercise.max}`} ${exercise.unit === 'seconds' ? 'sec' : exercise.unit === 'steps' ? 'steps' : 'reps'}${exercise.unilateral ? (exercise.unit === 'steps' ? ' each direction' : ' each side') : ''}`;
const dayTitle:Record<string,string>={sat:'Lower body + glutes',sun:'Rest',mon:'Upper body + core',tue:'Rest',wed:'Full body + glutes',thu:'Rest / light walking',fri:'Full rest'};
const targetMuscles:Record<string,string[]>={sat:['Thighs','Glutes','Hamstrings','Calves'],sun:['Recovery'],mon:['Shoulders','Arms','Core'],tue:['Recovery'],wed:['Full body','Glutes','Core'],thu:['Easy walking','Recovery'],fri:['Full recovery']};
const storedTheme = ():Theme => localStorage.getItem('sanafit-theme')==='light'?'light':'dark';
export default function App(){
 const today=useMemo(()=>dayForDate(new Date(),'Asia/Kabul'),[]);
 const [screen,setScreen]=useState<Screen>(()=>screenFromHash(window.location.hash));
 const currentWeek=useMemo(()=>weekStartKey(new Date(),'Asia/Kabul'),[]);
 const [theme,setTheme]=useState<Theme>(storedTheme);
 const [language,setLanguage]=useState<Language>(()=>localStorage.getItem('sanafit-language')==='fa-AF'?'fa-AF':'en');
 const appRoot=useRef<HTMLDivElement>(null);
 const [selectedDay,setSelectedDay]=useState(today);
 const [attendance,setAttendance]=useState<AttendanceRecord[]>([]);
 const [attendanceError,setAttendanceError]=useState('');
 const activeWeek=programWeeks[0];
 const selected=activeWeek.days.find(day=>day.id===selectedDay)??activeWeek.days[0];
 const isToday=selected.id===today;
 useEffect(()=>{attendanceDb.entries.toArray().then(setAttendance).catch(()=>setAttendanceError('Attendance storage is unavailable on this browser.'))},[]);
 useEffect(()=>{const syncScreen=()=>setScreen(screenFromHash(window.location.hash));window.addEventListener('hashchange',syncScreen);if(!window.location.hash)window.history.replaceState(null,'','#today');return()=>window.removeEventListener('hashchange',syncScreen)},[]);
 const navigate=(next:Screen)=>{if(screenFromHash(window.location.hash)!==next)window.location.hash=next;setScreen(next)};
 const toggleTheme=()=>setTheme(current=>{const next=current==='dark'?'light':'dark';localStorage.setItem('sanafit-theme',next);return next});
 const toggleLanguage=()=>setLanguage(current=>{const next:Language=current==='en'?'fa-AF':'en';localStorage.setItem('sanafit-language',next);return next});
 useEffect(()=>{
  const root=appRoot.current;if(!root)return;
  const translateTree=()=>{
   const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);let textNode:Text|null;
   while((textNode=walker.nextNode() as Text|null)){
    const current=textNode.nodeValue??'';const previousTranslation=translatedText.get(textNode);
    if(language==='en'){
     if(previousTranslation===current){textNode.nodeValue=originalText.get(textNode)??current;translatedText.delete(textNode)}
     else originalText.set(textNode,current);
    }else if(previousTranslation!==current){originalText.set(textNode,current);const translated=toDari(current);if(translated!==current){translatedText.set(textNode,translated);textNode.nodeValue=translated}}
   }
   const elements=root.querySelectorAll<HTMLElement>('*');
   for(const element of elements)for(const attribute of ['aria-label','aria-description','title','placeholder','alt']){
    const current=element.getAttribute(attribute);if(current===null)continue;
    let saved=originalAttributes.get(element);if(!saved){saved={};originalAttributes.set(element,saved)}
    const previous=saved[attribute];
    if(language==='en'){
     if(previous&&previous.translated===current){element.setAttribute(attribute,previous.original);delete saved[attribute]}
     else delete saved[attribute];
    }else if(!previous||previous.translated!==current){const translated=toDari(current);saved[attribute]={original:current,translated};if(translated!==current)element.setAttribute(attribute,translated)}
   }
  };
  translateTree();const observer=new MutationObserver(translateTree);observer.observe(root,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['aria-label','aria-description','title','placeholder','alt']});return()=>observer.disconnect();
 },[language,screen,selectedDay]);
 const toggleAttendance=async(dayId:string)=>{
  const id=attendanceId(currentWeek,dayId);
  try{const existing=attendance.find(row=>row.id===id);if(existing){await attendanceDb.entries.delete(id);setAttendance(rows=>rows.filter(row=>row.id!==id))}else{const entry:AttendanceRecord={id,week:currentWeek,dayId,checkedAt:new Date().toISOString()};await attendanceDb.entries.put(entry);void requestPersistentAttendanceStorage();setAttendance(rows=>[...rows.filter(row=>row.id!==id),entry])}setAttendanceError('')}catch{setAttendanceError('Could not save attendance. Keep this page open and try again.')}
 };
 const isAttended=(dayId:string)=>attendance.some(row=>row.id===attendanceId(currentWeek,dayId));
 return <div ref={appRoot} className={`guide-shell view-${screen}`} data-theme={theme} lang={language} dir={language==='fa-AF'?'rtl':'ltr'}>
  <header className="guide-header">
   <a className="guide-brand" href="#today" onClick={event=>{event.preventDefault();navigate('today');setSelectedDay(today)}} aria-label="SanaFit home"><span className="guide-brand-icon"><span className="brand-letter-s">S</span></span><span className="guide-brand-copy"><b>{language==='fa-AF'?'ثنا فیت':'SANAFIT'}</b><small>HOME WORKOUT PLAN</small></span></a>
   <nav className="guide-nav" aria-label="Main navigation"><button className={screen==='today'?'guide-nav-item current':'guide-nav-item'} onClick={()=>navigate('today')}><Target size={16}/> Workout</button><button className={screen==='week'?'guide-nav-item current':'guide-nav-item'} onClick={()=>navigate('week')}><CalendarDays size={16}/> Weekly plan</button><button className={screen==='exercises'?'guide-nav-item current':'guide-nav-item'} onClick={()=>navigate('exercises')}><Dumbbell size={16}/> Exercises</button><button className={screen==='nutrition'?'guide-nav-item current':'guide-nav-item'} onClick={()=>navigate('nutrition')}><Apple size={16}/> Nutrition</button><button className={screen==='groceries'?'guide-nav-item current':'guide-nav-item'} onClick={()=>navigate('groceries')}><ShoppingCart size={16}/> {language==='fa-AF'?'خرید':'Grocery list'}</button><button className={screen==='progress'?'guide-nav-item current':'guide-nav-item'} onClick={()=>navigate('progress')}><CheckCircle2 size={16}/> Progress</button></nav>
   <div className="guide-header-actions"><button className="language-toggle" onClick={toggleLanguage} aria-label="Switch language"><Languages size={15}/>{language==='en'?'دری':'English'}</button><button className="guide-theme-toggle" onClick={toggleTheme} aria-label={`Switch to ${theme==='dark'?'light':'dark'} mode`} title={`Switch to ${theme==='dark'?'light':'dark'} mode`}>{theme==='dark'?<Sun size={16}/>:<Moon size={16}/>}<span>{theme==='dark'?'Light mode':'Dark mode'}</span></button><button className="guide-print" onClick={()=>window.print()}><Printer size={16}/><span>Print plan</span></button></div>
  </header>
  <main className="guide-main">
   {screen==='today'&&<>
    <section className="guide-intro"><div className="guide-overline">{isToday?'YOUR WORKOUT TODAY':'WEEKLY HOME PLAN'}</div><h1>{isToday?`Today · ${selected.name}`:selected.name}</h1><p>{activeWeek.approach}</p></section>
    <NutritionSpotlight onOpen={()=>navigate('nutrition')}/>
    <DayPicker selected={selectedDay} today={today} days={activeWeek.days} onSelect={setSelectedDay}/>
    <DayOverview day={selected} isToday={isToday} attended={isAttended(selected.id)} onToggle={()=>void toggleAttendance(selected.id)}/>
    {selected.exercises.length>0&&<Warmup/>}<ExerciseList day={selected}/><ProgressionNote/>
   </>}
   {screen==='week'&&<>
    <section className="guide-intro week-intro"><div><div className="guide-overline">SANA’S HOME WORKOUT SCHEDULE</div><h1>{activeWeek.title}</h1><p>{activeWeek.approach}</p></div><button className="guide-print large-print" onClick={()=>window.print()}><Printer size={16}/> Print plan</button></section>
    <h1 className="week-print-title">SanaFit · Weekly Home Plan</h1>
    <div className="week-plan-list">{activeWeek.days.map(day=><WeekDay key={day.id} day={day} attended={isAttended(day.id)} onToggle={()=>void toggleAttendance(day.id)} onOpen={()=>{setSelectedDay(day.id);navigate('today')}}/>)}</div>
   </>}
   {screen==='exercises'&&<ExerciseLibrary/>}
   {screen==='progress'&&<ProgressPage attendance={attendance} currentWeek={currentWeek}/ >}
   {screen==='nutrition'&&<NutritionPage/>}
   {screen==='groceries'&&<GroceryPage currentWeek={currentWeek} language={language}/>}
   {attendanceError&&<div role="alert" className="attendance-error">{attendanceError}</div>}
  </main>
  <footer className="guide-footer"><span><Activity size={15}/> SANAFIT</span><span>Home program · workouts Saturday, Monday & Wednesday</span><span>Stop for sharp pain, dizziness, chest pain, or unusual breathing difficulty.</span><span className="footer-credit">by <a href="https://sabiry.dev" target="_blank" rel="noreferrer">sabiry.dev</a></span></footer>
 </div>;
}
function DayPicker({selected,today,days,onSelect}:{selected:string;today:string;days:TrainingDay[];onSelect:(day:string)=>void}){return <div className="day-picker" aria-label="Choose workout day">{dayKeys.map(key=>{const day=days.find(item=>item.id===key)!;return <button key={key} className={`day-pick ${selected===key?'day-pick-active':''} ${today===key?'day-pick-today':''}`} onClick={()=>onSelect(day.id)} aria-pressed={selected===key}><span>{day.name.slice(0,3)}</span><i>{day.exercises.length?'TRAIN':'REST'}</i></button>})}</div>}
function NutritionSpotlight({onOpen}:{onOpen:()=>void}){return <button className="nutrition-spotlight" onClick={onOpen}><span className="nutrition-spotlight-icon"><Apple size={25}/></span><span className="nutrition-spotlight-copy"><span className="guide-overline">FUEL YOUR STRENGTH GOAL</span><b>Sana’s food plan</b><small>Simple meals, healthy weight gain, and a progress tracker</small></span><span className="nutrition-spotlight-targets"><span><b>1,900–2,100</b><small>calories / day</small></span><i/><span><b>65–80+ g</b><small>protein / day</small></span></span><span className="nutrition-spotlight-cta">Open nutrition <ChevronRight size={17}/></span></button>}
function DayOverview({day,isToday,attended,onToggle}:{day:TrainingDay;isToday:boolean;attended:boolean;onToggle:()=>void}){return <section className="day-overview"><div className="day-overview-top"><span className="focus-label"><Target size={15}/>{isToday?'TODAY’S FOCUS':'DAY FOCUS'}</span></div><h2>{dayTitle[day.id]}</h2><div className="muscle-tags">{targetMuscles[day.id].map(muscle=><span key={muscle}>{muscle}</span>)}</div><div className="day-facts"><span><Dumbbell size={16}/>{day.exercises.length?`${day.exercises.length} exercises`:'Recovery day'}</span><span><Clock3 size={16}/>{day.exercises.length?'About 30–45 minutes':day.id==='thu'?'Optional light walk':'Rest'}</span></div>{day.exercises.length>0&&<><p className="day-tip">Use your home equipment and move with control. Most rests are 60–90 seconds; take up to 90–120 seconds after squats, lunges, and Romanian deadlifts.</p><button className={`attendance-toggle ${attended?'attended':''}`} onClick={onToggle} aria-pressed={attended}>{attended?<Check size={18}/>:<span className="attendance-empty"/>}<span><b>{attended?'Workout completed':'Mark workout complete'}</b><small>{attended?'Checked for this week':'Tap after you finish your home workout'}</small></span></button></>}</section>}
function Warmup(){return <section className="warmup-card"><div><div className="guide-overline">BEFORE EVERY WORKOUT</div><h2>Warm up · about 5 minutes</h2></div><ul>{warmup.map(item=><li key={item}>{item}</li>)}</ul></section>}
function ExerciseList({day}:{day:TrainingDay}){if(!day.exercises.length)return <section className="exercise-section rest-section"><div className="rest-symbol">✦</div><div><h2>{day.id==='thu'?'Rest or take a light walk':'Rest and recover'}</h2><p>{day.id==='sun'?'Sunday is a full rest day.':day.id==='thu'?'Keep it easy with optional light walking.':'Friday is your full rest day.'} No catch-up workout is needed.</p></div></section>;return <section className="exercise-section"><div className="exercise-section-head"><div><div className="guide-overline">IN ORDER</div><h2>Today’s exercises</h2></div><span>{day.exercises.length} movements</span></div><div className="exercise-cards">{day.exercises.map((exercise,index)=><ExerciseCard key={`${exercise.id}-${index}`} exercise={exercise} index={index}/>)}</div></section>}
const exerciseCategories=['All','Legs','Chest','Back','Shoulders','Arms','Core'] as const;
type ExerciseCategory=typeof exerciseCategories[number];
function categoryFor(exercise:Exercise):Exclude<ExerciseCategory,'All'>{
 const name=exercise.name.toLowerCase();
 if(/crunch|plank|knee raise|dead bug|bird dog|balance/.test(name))return 'Core';
 if(/curl|triceps|pushdown|extension/.test(name)&&!/leg extension|leg curl/.test(name))return 'Arms';
 if(/lateral raise|rear.?delt|shoulder/.test(name))return 'Shoulders';
 if(/bench|chest|pec deck|fly/.test(name))return 'Chest';
 if(/pulldown|pullover|row/.test(name))return 'Back';
 return 'Legs';
}
function ExerciseLibrary(){
 const [category,setCategory]=useState<ExerciseCategory>('All');
 const [query,setQuery]=useState('');
 const [offlineBusy,setOfflineBusy]=useState(false);
 const [offlineProgress,setOfflineProgress]=useState({done:0,total:0});
 const [offlineMessage,setOfflineMessage]=useState('');
 const saveForOffline=async()=>{
  setOfflineBusy(true);setOfflineMessage('');setOfflineProgress({done:0,total:0});
  try{const result=await cacheAllExerciseMedia((done,total)=>setOfflineProgress({done,total}));setOfflineMessage(result.failed?`Saved ${result.saved} of ${result.total} demos. Connect to the internet and retry the remaining files.`:`All ${result.total} exercise demos are saved on this device. SanaFit can now open offline.`)}catch{setOfflineMessage('Offline saving is unavailable here. Open SanaFit over HTTPS and try again.')}finally{setOfflineBusy(false)}
 };
 const catalog=useMemo(()=>{
  const seen=new Set<string>();
  return allExercises.filter(exercise=>{const key=exercise.name.toLowerCase();if(seen.has(key))return false;seen.add(key);return true});
 },[]);
 const filtered=catalog.filter(exercise=>(category==='All'||categoryFor(exercise)===category)&&exercise.name.toLowerCase().includes(query.trim().toLowerCase()));
 return <>
  <section className="guide-intro"><div className="guide-overline">HOME MOVEMENT DIRECTORY</div><h1>Exercises in Sana’s plan</h1><p>Browse the movements in the weekly home program. Search by name or filter by category; each exercise includes equipment, sets, reps, rest, and form guidance. Exact demos appear where an accurate animation is available.</p></section>
  <p className="demo-attribution">Exercise demos: <a href={exerciseGifCredits.exerciseGym} target="_blank" rel="noreferrer">Exercise Gym GIFs DB</a> and the custom files supplied in the New Exersices folder.</p>
  <section className="offline-pack"><div><div className="guide-overline">OFFLINE ACCESS</div><h2>Take SanaFit with you</h2><p>Save all exercise demos on this device. After the first online visit, the workout plan will open without an internet connection.</p></div><div className="offline-pack-action"><button className="offline-pack-button" onClick={()=>void saveForOffline()} disabled={offlineBusy}><Download size={16}/>{offlineBusy?`Saving ${offlineProgress.done}/${offlineProgress.total||'…'}`:'Save all demos offline'}</button>{offlineMessage&&<small className="offline-pack-status" role="status">{offlineMessage}</small>}</div></section>
  <div className="library-tools"><label className="exercise-search"><Search size={17}/><input type="search" value={query} onChange={event=>setQuery(event.target.value)} placeholder="Search plan exercises" aria-label="Search plan exercises"/></label><span className="library-count">{filtered.length} of {catalog.length} exercises</span></div>
  <div className="library-categories" aria-label="Filter exercises by category">{exerciseCategories.map(item=><button key={item} className={category===item?'library-category active':'library-category'} onClick={()=>setCategory(item)} aria-pressed={category===item}>{item}</button>)}</div>
  {filtered.length?<div className="exercise-cards library-exercise-cards">{filtered.map((exercise,index)=><div className="library-entry" key={`${exercise.id}-${exercise.name}`}><div className="library-entry-label"><span>{categoryFor(exercise)}</span><span>IN YOUR PROGRAM</span></div><ExerciseCard exercise={exercise} index={index}/></div>)}</div>:<div className="library-empty">No plan exercises match that search.</div>}
 </>;
}
function ExerciseCard({exercise,index}:{exercise:Exercise;index:number}){const cues=cueFor(exercise.id);const[mediaUnavailable,setMediaUnavailable]=useState(false);const gifUrl=exerciseMedia[exercise.id];return <article className="guide-exercise-card"><div className="exercise-visual" aria-label={`Exercise guidance for ${exercise.name}`}>{gifUrl&&!mediaUnavailable?<img className="exercise-gif" src={gifUrl} alt={`${exercise.name} movement demonstration`} loading="lazy" onError={()=>setMediaUnavailable(true)}/>:<div className="visual-empty"><span className="visual-icon"><Dumbbell size={21}/></span><b>{mediaUnavailable?'Demo unavailable':'Exercise guide'}</b><small>{exerciseDemoNotes[exercise.id]??'Follow the setup and form cues below'}</small></div>}<span className="exercise-number">{String(index+1).padStart(2,'0')}</span>{gifUrl&&exerciseDemoNotes[exercise.id]&&<small className="exercise-demo-note">{exerciseDemoNotes[exercise.id]}</small>}</div><div className="exercise-information"><div className="exercise-title-row"><div><span className="exercise-kicker">EXERCISE {String(index+1).padStart(2,'0')}</span><h3>{exercise.name}</h3></div><span className="dose-pill">{dose(exercise)}</span></div><div className="exercise-meta"><span><Dumbbell size={14}/>{cues.equipment}</span><span><Clock3 size={14}/>Rest {exercise.rest}</span></div><p className="exercise-muscles"><b>Targets</b> {cues.muscles}</p><p className="exercise-hint">{cues.execution}</p><details className="exercise-cues"><summary>Setup and form cues <ChevronDown size={15}/></summary><div className="cue-content"><p><b>Setup</b>{cues.setup}</p><p><b>Movement</b>{cues.execution}</p><p><b>Breathing</b>{cues.breathing}</p><p><b>Avoid</b>{cues.mistakes}</p>{exercise.alternatives?.length?<p><b>Alternative</b>{exercise.alternatives.join(' or ')}</p>:null}</div></details></div></article>}
function WeekDay({day,attended,onToggle,onOpen}:{day:Day;attended:boolean;onToggle:()=>void;onOpen:()=>void}){return <article className="week-plan-card"><div className="week-plan-heading"><div><span>{day.name.toUpperCase()}</span><h2>{dayTitle[day.id]}</h2></div>{day.exercises.length>0&&<AttendanceButton attended={attended} onToggle={onToggle}/>}</div>{day.exercises.length?<><ol>{day.exercises.map(ex=><li key={ex.id}><button onClick={onOpen}><span>{ex.name}</span><b>{dose(ex)}</b></button></li>)}</ol><button className="week-detail-link" onClick={onOpen}>Open exercise demos and cues <ChevronRight size={14}/></button></>:<p className="week-rest-text">Rest day · No workout attendance needed</p>}</article>}
function AttendanceButton({attended,onToggle}:{attended:boolean;onToggle:()=>void}){return <button className={`week-attendance ${attended?'attended':''}`} onClick={onToggle} aria-pressed={attended}>{attended?<Check size={15}/>:<span className="attendance-empty small-empty"/>}{attended?'Completed':'Mark complete'}</button>}
function ProgressionNote(){return <><aside className="plan-note"><Info size={17}/><div><b>Progress gradually</b><p>{programWeeks[0].approach} Rest 60–90 seconds between most sets and up to 90–120 seconds after squats, lunges, and Romanian deadlifts.</p></div></aside><aside className="plan-note safety-note"><Info size={17}/><div><b>Train safely</b><p>Stop if you experience sharp pain, dizziness, chest pain, or unusual breathing difficulty. For healthy weight and muscle gain, pair this training with the food program and enough daily calories and protein.</p></div></aside></>}
function ProgressPage({attendance,currentWeek}:{attendance:AttendanceRecord[];currentWeek:string}){const thisWeek=attendance.filter(row=>row.week===currentWeek);return <><section className="guide-intro"><div className="guide-overline">CONSISTENCY & PROGRESSION</div><h1>Your progress</h1><p>Check off each home session after you complete it. Your history stays on this device.</p></section><div className="progress-stats"><article><span>Sessions this week</span><b>{thisWeek.length}<small> / 3</small></b></article><article><span>Total sessions checked in</span><b>{attendance.length}</b></article><article><span>Weekly plan</span><b>3<small> workouts</small></b></article></div><section className="progress-week-card"><header><div><span>THIS WEEK</span><h2>Workout check-ins</h2></div><b>{thisWeek.length}/3</b></header><div className="progress-track"><i style={{width:`${thisWeek.length/3*100}%`}}/></div><div className="attendance-days">{scheduledDays.map(dayId=>{const day=programWeeks[0].days.find(value=>value.id===dayId)!;const done=thisWeek.some(record=>record.dayId===dayId);return <div key={dayId} className={done?'attendance-dot done':'attendance-dot'}><span>{day.name.slice(0,3)}</span>{done?<Check size={14}/>:<i/>}</div>})}</div></section><aside className="plan-note"><Info size={17}/><div><b>Build strength gradually</b><p>Repeat the same plan each week. Add reps with controlled form; once you reach the top of the range easily, increase band tension, slow repetitions, range of motion, variation difficulty, or dumbbell weight.</p></div></aside></>}

const mealTimes=[
 {id:'breakfast',time:'6:30–7:00 AM',title:'Breakfast',options:['2 eggs, 60 g naan, 200 ml whole milk','40 g oats, 250 ml whole milk, 1 banana, 2 dates'],calories:'~400–450 kcal'},
 {id:'snack',time:'9:30–10:00 AM',title:'Morning snack',options:['1 banana + 15–20 g walnuts or almonds','2–3 dates + 1 tbsp peanut butter + a glass of milk','150 g full-fat yogurt + 15 g nuts'],calories:'~180–300 kcal'},
 {id:'lunch',time:'12:30–1:00 PM',title:'Main meal',options:['150 g cooked rice + 75–100 g chicken + vegetables + 1 tsp oil','200–250 g potatoes + 2 eggs + 100–150 g yogurt','150–200 g cooked beans + 60–80 g naan + 100 g yogurt','Rice + beans + yogurt'],calories:'~400–550 kcal'},
 {id:'shake',time:'3:30–4:00 PM',title:'Afternoon shake',options:['250 ml whole milk + 1 banana + 30 g oats + 1 tbsp peanut butter + 2 dates'],calories:'~500 kcal · 16–18 g protein'},
 {id:'dinner',time:'6:30–7:00 PM',title:'Dinner',options:['2 eggs + 60 g naan + 30 g cheese + tomato or cucumber','Leftover rice + chicken','Beans + naan + yogurt','Potatoes + eggs + yogurt'],calories:'~350–500 kcal'},
 {id:'evening',time:'8:30–9:00 PM',title:'Evening snack',options:['200 ml whole milk','150 g yogurt + nuts','Banana + peanut butter','2 dates + milk','Cheese + a small piece of naan'],calories:'~150–300 kcal'}
];
const weeklyMenu=[
 {day:'Saturday',meals:['Eggs + naan + milk','Banana + nuts','Rice + chicken + yogurt','Homemade shake','Eggs + naan + cheese','Yogurt + nuts']},
 {day:'Sunday',meals:['Oats + milk + banana + dates','Yogurt + nuts','Potatoes + 2 eggs + yogurt','Homemade shake','Beans + naan + cheese','Milk + 2 dates']},
 {day:'Monday',meals:['Eggs + naan + milk','Banana + peanut butter','Rice + beans + yogurt','Half serving PAN Anabolic Mass','Eggs + naan + cheese','Yogurt + nuts']},
 {day:'Tuesday',meals:['Oats + milk + banana + peanut butter','Dates + nuts','Chicken + potatoes + yogurt','Homemade shake','Beans + naan','Milk']},
 {day:'Wednesday',meals:['Eggs + naan + milk','Banana + nuts','Rice + chicken','Half serving PAN Anabolic Mass after workout','Eggs + potatoes + yogurt','Milk + dates']},
 {day:'Thursday',meals:['Oats + milk + banana + dates','Yogurt + peanut butter','Beans + rice + yogurt','Homemade shake','Eggs + naan + cheese','Banana + milk']},
 {day:'Friday',meals:['Eggs + naan + milk','Banana + nuts','Potatoes + beans + yogurt','Homemade shake or half serving mass gainer','Eggs + naan + cheese','Milk + dates']}
];
const grocerySections=[
 {title:'Protein & dairy',items:[['eggs','Eggs','18–20 large','Breakfasts, dinners, and a few lunch swaps'],['milk','Whole milk','4 litres','Drinks, oats, and homemade shakes'],['yogurt','Full-fat yogurt','1–1.2 kg','Meal sides and quick snacks'],['chicken','Chicken','300–400 g','For 2–3 rice or potato meals'],['beans','Dried beans','300 g dry (or 2 cans)','For 2–3 flexible meals'],['cheese','Cheese','150 g','A few dinners and snacks']]},
 {title:'Grains & filling foods',items:[['naan','Naan','7–9 small pieces','About 500–600 g total'],['rice','Rice','350–450 g dry','Makes several cooked portions'],['oats','Oats','250 g','For 2–3 breakfasts or shakes'],['potatoes','Potatoes','1–1.2 kg','Lunch or dinner swaps']]},
 {title:'Fruit, nuts & pantry',items:[['banana','Bananas','10–12','Breakfasts, snacks, and shakes'],['dates','Dates','24–30','For breakfasts, snacks, and shakes'],['nuts','Walnuts or almonds','200 g','Small handfuls for snacks'],['peanut-butter','Peanut butter','1 small jar','For shakes and easy snacks'],['vegetables','Tomatoes and cucumber','4–6 pieces total','Fresh sides with meals'],['oil','Cooking oil','Check pantry','Small amount for cooking']]}
];
const groceryDariNames:Record<string,string>={eggs:'تخم‌مرغ',milk:'شیر پرچرب',yogurt:'ماست چرب',chicken:'گوشت مرغ',beans:'لوبیای خشک',cheese:'پنیر',naan:'نان',rice:'برنج',oats:'جودوسر',potatoes:'کچالو',banana:'کیله',dates:'خرما',nuts:'بادام یا چهارمغز',"peanut-butter":'کرهٔ بادام‌زمینی',vegetables:'بادنجان رومی و بادرنگ',oil:'روغن آشپزی'};
const groceryDariAmounts:Record<string,string>={eggs:'۱۸ تا ۲۰ دانه',milk:'۴ لیتر',yogurt:'۱ تا ۱٫۲ کیلوگرام',chicken:'۳۰۰ تا ۴۰۰ گرام',beans:'۳۰۰ گرام خشک (یا ۲ قوطی)',cheese:'۱۵۰ گرام',naan:'۷ تا ۹ قرص کوچک',rice:'۳۵۰ تا ۴۵۰ گرام خشک',oats:'۲۵۰ گرام',potatoes:'۱ تا ۱٫۲ کیلوگرام',banana:'۱۰ تا ۱۲ دانه',dates:'۲۴ تا ۳۰ دانه',nuts:'۲۰۰ گرام',"peanut-butter":'یک شیشهٔ کوچک',vegetables:'۴ تا ۶ دانه روی‌هم',oil:'موجودی خانه را ببینید'};
const groceryDariNotes:Record<string,string>={eggs:'برای صبحانه، شام و چند گزینهٔ ناهار',milk:'برای نوشیدن، جودوسر و شیک خانگی',yogurt:'کنار غذا و برای میان‌وعده',chicken:'برای ۲ تا ۳ وعده با برنج یا کچالو',beans:'برای ۲ تا ۳ وعدهٔ دلخواه',cheese:'برای چند شام و میان‌وعده',naan:'در مجموع حدود ۵۰۰ تا ۶۰۰ گرام',rice:'چند وعده برنج پخته می‌دهد',oats:'برای ۲ تا ۳ صبحانه یا شیک',potatoes:'برای ناهار یا شام',banana:'برای صبحانه، میان‌وعده و شیک',dates:'برای صبحانه، میان‌وعده و شیک',nuts:'هر بار یک مشت کوچک',"peanut-butter":'برای شیک و میان‌وعدهٔ ساده',vegetables:'برای خوردن در کنار غذا',oil:'مقدار کمی برای پخت‌وپز'};
const dariDigitsLocal=(value:number)=>String(value).replace(/[0-9]/g,d=>String.fromCharCode(1776+Number(d)));
function GroceryPage({currentWeek,language}:{currentWeek:string;language:Language}){
 const storageKey=`sanafit-grocery-v1:${currentWeek}`;
 const [bought,setBought]=useState<string[]>(()=>{try{return JSON.parse(localStorage.getItem(storageKey)||'[]')}catch{return []}});
 const total=grocerySections.reduce((sum,section)=>sum+section.items.length,0);
 const toggle=(id:string)=>setBought(previous=>{const next=previous.includes(id)?previous.filter(item=>item!==id):[...previous,id];localStorage.setItem(storageKey,JSON.stringify(next));return next});
 const reset=()=>{localStorage.removeItem(storageKey);setBought([])};
 return <>
  <section className="guide-intro grocery-intro"><div className="guide-overline">{language==='fa-AF'?'یک‌بار خرید کنید؛ تمام هفته خوب غذا بخورید':'SHOP ONCE · EAT WELL ALL WEEK'}</div><h1>{language==='fa-AF'?'فهرست خرید هفتگی ثنا':'Sana’s weekly grocery list'}</h1><p>{language==='fa-AF'?'این فهرست برای یک نفر و بر بنیاد برنامهٔ غذایی هفت‌روزه آماده شده است. مقدارها تقریبی است؛ مواد موجود در خانه و گزینه‌هایی را که انتخاب می‌کنید در نظر بگیرید.':'A flexible one-person list based on the 7-day menu. Amounts cover the meals and swaps in the plan; adjust for what you already have and the options you choose.'}</p></section>
  <section className="grocery-summary"><div className="grocery-summary-icon"><ShoppingCart size={21}/></div><div><span>{language==='fa-AF'?'خرید این هفته':'THIS WEEK’S SHOP'}</span><b>{language==='fa-AF'?`${dariDigitsLocal(bought.length)} قلم از ${dariDigitsLocal(total)} قلم تهیه شده`:`${bought.length} of ${total} items picked up`}</b><i><span style={{width:`${bought.length/total*100}%`}}/></i></div><button onClick={()=>window.print()}><Printer size={16}/>{language==='fa-AF'?'چاپ فهرست':'Print'}</button></section>
  <aside className="grocery-note"><Info size={17}/><p><b>{language==='fa-AF'?'مقدارها برای یک نفر و تقریبی است.':'Flexible quantities for one person.'}</b> {language==='fa-AF'?'چون برای هر وعده چند گزینه دارید، لازم نیست همهٔ مواد را دقیقاً به همین مقدار بخرید. هرچه در خانه دارید از فهرست کم کنید. پودر افزایش وزن اختیاری است و در این فهرست نیامده است.':'This plan includes meal alternatives, so you do not need every item in the exact amounts if you prefer different swaps. Optional mass gainer is not included.'}</p></aside>
  <div className="grocery-sections">{grocerySections.map((section,index)=><section className="grocery-category" key={section.title}><header><span className="grocery-category-number">{language==='fa-AF'?dariDigitsLocal(index+1):String(index+1).padStart(2,'0')}</span><h2>{language==='fa-AF'?['پروتین و لبنیات','نان و مواد سیرکننده','میوه، مغزها و مواد خانه'][index]:section.title}</h2><small>{language==='fa-AF'?`${dariDigitsLocal(section.items.filter(item=>bought.includes(item[0])).length)} از ${dariDigitsLocal(section.items.length)} خرید شده`:`${section.items.filter(item=>bought.includes(item[0])).length}/${section.items.length} checked`}</small></header><div>{section.items.map(([id,name,amount,note])=><button key={id} className={`grocery-item ${bought.includes(id)?'is-bought':''}`} aria-pressed={bought.includes(id)} aria-label={language==='fa-AF'?`${groceryDariNames[id]}، ${groceryDariAmounts[id]}`:undefined} onClick={()=>toggle(id)}><span className="grocery-check">{bought.includes(id)&&<Check size={15}/>}</span><span className="grocery-item-copy"><b>{language==='fa-AF'?groceryDariNames[id]:name}</b><small>{language==='fa-AF'?groceryDariNotes[id]:note}</small></span><strong>{language==='fa-AF'?groceryDariAmounts[id]:amount}</strong></button>)}</div></section>)}</div>
  <section className="grocery-pantry"><h2>{language==='fa-AF'?'پیش از خرید، مواد خانه را ببینید':'Check your pantry first'}</h2><p>{language==='fa-AF'?'ممکن است روغن، نمک و ادویه‌های روزمره در خانه داشته باشید. پودر پان انابولیک مَس اختیاری است؛ فقط اگر ثنا خواست و برایش مناسب بود بخرید. شیک خانگی هم در برنامه شامل است.':'Oil, salt, and everyday spices may already be at home. Buy the optional PAN Anabolic Mass only if Sana wants it and it suits her; the homemade shake is already part of the plan.'}</p></section>
  <button className="grocery-reset" onClick={reset}><RotateCcw size={15}/>{language==='fa-AF'?'نشان‌های خرید این هفته را پاک کنید':'Clear this week’s checkmarks'}</button>
 </>;
}
type NutritionTab='today'|'week'|'guide';
function NutritionPage(){
 const [tab,setTab]=useState<NutritionTab>('today');
 const [day,setDay]=useState(()=>new Intl.DateTimeFormat('en-US',{weekday:'long',timeZone:'Asia/Kabul'}).format(new Date()));
 const [checked,setChecked]=useState<Record<string,string[]>>(()=>{try{return JSON.parse(localStorage.getItem('sanafit-meals-v1')||'{}')}catch{return {}}});
 const [weights,setWeights]=useState<{date:string;kg:number}[]>(()=>{try{return JSON.parse(localStorage.getItem('sanafit-weight-v1')||'[]')}catch{return []}});
 const [weightInput,setWeightInput]=useState('');
 const dateKey=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kabul'}).format(new Date());
 const dayCheck=checked[dateKey]||[];
 const toggleMeal=(id:string)=>setChecked(previous=>{const next={...previous,[dateKey]:dayCheck.includes(id)?dayCheck.filter(item=>item!==id):[...dayCheck,id]};localStorage.setItem('sanafit-meals-v1',JSON.stringify(next));return next});
 const addWeight=(event:FormEvent<HTMLFormElement>)=>{event.preventDefault();const value=Number(weightInput);if(!Number.isFinite(value)||value<25||value>300)return;const next=[...weights,{date:dateKey,kg:value}].sort((a,b)=>a.date.localeCompare(b.date));setWeights(next);localStorage.setItem('sanafit-weight-v1',JSON.stringify(next));setWeightInput('')};
 const lastEntries=weights.slice(-7);const average=lastEntries.length?lastEntries.reduce((sum,item)=>sum+item.kg,0)/lastEntries.length:undefined;
 const selectedMenu=weeklyMenu.find(item=>item.day===day)||weeklyMenu[0];
 return <>
  <section className="guide-intro nutrition-intro"><div className="guide-overline">FOOD, FUEL & GENTLE PROGRESS</div><h1>Sana’s nutrition plan</h1><p>A flexible home-friendly plan for gradual weight and strength gain. Choose what fits her appetite and routine; the options are guides, not strict rules.</p></section>
  <div className="nutrition-targets"><article><span>DAILY ENERGY GUIDE</span><b>1,900–2,100 <small>kcal</small></b><i>Approximate starting range</i></article><article><span>PROTEIN GUIDE</span><b>65–80+ <small>g</small></b><i>Spread across the day</i></article><article><span>GRADUAL GAIN</span><b>0.2–0.4 <small>kg / week</small></b><i>Use weekly averages</i></article></div>
  <section className="nutrition-goal"><div className="nutrition-goal-icon"><TrendingUp size={20}/></div><div className="nutrition-goal-copy"><span>HER MILESTONES</span><b>45 kg <i>→</i> 55 kg <i>→</i> 60 kg</b><small>First goal, then a later goal · progress at a comfortable pace</small></div><div className="nutrition-goal-mark">SANA’S PLAN</div></section>
  <div className="nutrition-tabs" role="tablist" aria-label="Nutrition plan sections"><button role="tab" aria-selected={tab==='today'} className={tab==='today'?'active':''} onClick={()=>setTab('today')}><Clock3 size={15}/> Daily rhythm</button><button role="tab" aria-selected={tab==='week'} className={tab==='week'?'active':''} onClick={()=>setTab('week')}><CalendarDays size={15}/> 7-day menu</button><button role="tab" aria-selected={tab==='guide'} className={tab==='guide'?'active':''} onClick={()=>setTab('guide')}><TrendingUp size={15}/> Weight & tips</button></div>
  {tab==='today'&&<>
   <div className="nutrition-section-heading"><div><div className="guide-overline">SMALL, REGULAR MEALS</div><h2>Today’s meal rhythm</h2></div><span className="meal-check-summary">{dayCheck.length} of {mealTimes.length} checked</span></div>
   <div className="meal-day-progress" role="progressbar" aria-label="Meals checked today" aria-valuenow={dayCheck.length} aria-valuemin={0} aria-valuemax={mealTimes.length}><i style={{width:`${dayCheck.length/mealTimes.length*100}%`}}/></div>
   <div className="meal-timeline">{mealTimes.map((meal,index)=><article className={`meal-card ${dayCheck.includes(meal.id)?'meal-done':''}`} key={meal.id}><div className="meal-time"><i>{String(index+1).padStart(2,'0')}</i><span>{meal.time}</span></div><div className="meal-body"><header><div><h3>{meal.title}</h3><span>{meal.calories}</span></div>{meal.options.length>1&&<span className="meal-choice-label">Choose one</span>}<button className="meal-check" onClick={()=>toggleMeal(meal.id)} aria-pressed={dayCheck.includes(meal.id)} aria-label={`${dayCheck.includes(meal.id)?'Unmark':'Mark'} ${meal.title} complete`}>{dayCheck.includes(meal.id)?<Check size={16}/>:null}</button></header><ul>{meal.options.map(option=><li key={option}>{option}</li>)}</ul>{meal.id==='shake'&&<p className="meal-tip">Small appetite? Have half now and the rest later. On workout days, the optional mass gainer can go after training instead.</p>}</div></article>)}</div>
   <aside className="nutrition-callout"><Apple size={18}/><p><b>Keep it flexible.</b> Pick one option for each “choose one” meal. If a portion feels too big, split it up or choose an easy snack later.</p></aside>
  </>}
  {tab==='week'&&<>
   <div className="nutrition-section-heading"><div><div className="guide-overline">A SIMPLE WEEK OF IDEAS</div><h2>Seven-day menu</h2></div></div>
   <div className="menu-day-picker">{weeklyMenu.map(item=><button key={item.day} onClick={()=>setDay(item.day)} className={day===item.day?'selected':''} aria-pressed={day===item.day}>{item.day.slice(0,3)}</button>)}</div>
   <section className="menu-day-card"><header><div><span>MENU FOR</span><h3>{selectedMenu.day}</h3></div><span className="menu-flex-label">Swap options freely</span></header><div className="menu-meals">{selectedMenu.meals.map((meal,index)=><article key={mealTimes[index].id}><span>{mealTimes[index].time}</span><b>{mealTimes[index].title}</b><p>{meal}</p></article>)}</div></section>
   <p className="nutrition-footnote">The PAN Anabolic Mass entry is optional, is not a meal replacement, and can be swapped for the homemade shake or another snack.</p>
  </>}
  {tab==='guide'&&<>
   <div className="nutrition-section-heading"><div><div className="guide-overline">A CALM WAY TO TRACK PROGRESS</div><h2>Weight & practical tips</h2></div></div>
   <section className="weight-tracker"><div className="weight-tracker-head"><div><span>RECENT WEIGHT ENTRIES</span><b>{average?`${average.toFixed(1)} kg`:'No entries yet'}</b><small>{average?'Average of the latest '+lastEntries.length+' entries':'Add a morning weight when convenient'}</small></div><div className="weight-badge"><TrendingUp size={19}/></div></div><form onSubmit={addWeight}><label htmlFor="weight-entry">Weight today (kg)</label><input id="weight-entry" type="number" inputMode="decimal" min="25" max="300" step="0.1" value={weightInput} onChange={event=>setWeightInput(event.target.value)} placeholder="e.g. 45.2"/><button type="submit" disabled={!weightInput}>Save entry</button></form>{lastEntries.length>0&&<div className="weight-history">{lastEntries.slice().reverse().map((entry,index)=><div key={`${entry.date}-${index}`}><span>{entry.date}</span><b>{entry.kg.toFixed(1)} kg</b></div>)}</div>}<p className="meal-tip">For a more useful trend, weigh 2–3 mornings a week after using the bathroom and before breakfast, in similar clothing. Look at the average, not a single day.</p></section>
   <div className="nutrition-tips-grid"><article><b>If the average stays flat</b><p>After 2–3 weeks without an upward trend, add about 100–150 kcal a day: a little extra peanut butter, milk, nuts, naan, yogurt, or shake.</p></article><article><b>Easy calorie additions</b><p>Peanut butter (1 tbsp) ~90–100 kcal · nuts (20 g) ~120 · whole milk (200 ml) ~120 · banana ~100 · 2 dates ~40–50 · cheese (30 g) ~100.</p></article><article><b>Make the week easier</b><p>Batch rice, chicken, beans, and potatoes once or twice weekly; refrigerate or freeze portions safely. Keep quick foods on hand: milk, yogurt, fruit, dates, nuts, cheese, naan.</p></article><article><b>Optional mass gainer</b><p>The supplied plan lists half a serving (60 g) of PAN Anabolic Mass at about 215 kcal and 24 g protein. It is optional, not a meal replacement; reduce the shake if it feels like too much.</p></article></div>
   <aside className="nutrition-callout"><Info size={18}/><p>Targets and food estimates are approximate, based on the supplied plan. Adjust for appetite and how she feels; if she has a health condition or concerns about weight, a qualified health professional can personalize the plan.</p></aside>
  </>}
  <div className="nutrition-local-note">Meal check-ins and weight entries save in this browser on this device.</div>
 </>;
}
