import React, { useState } from 'react';
import { isBookedNight, rangeCrossesBooked, todayInKolkata } from '../../utils/bookingStatus';
import { kolkataToday } from '../../utils/tripDates';

// Shared month calendar for the classic capsule and the Trip Fit
// understood card, so both editors pick dates identically.
// onSelect(isoDate) fires per click; the parent owns target
// (check-in vs check-out) and what happens next (glide / close).
const CalendarPicker = ({ checkIn, checkOut, target, onSelect, bookedRanges = [], className = '', singleLabel = '' }) => {
  const [calendarMonth, setCalendarMonth] = useState(() => {
    const anchor = checkIn ? new Date(`${checkIn}T00:00:00`) : kolkataToday();
    return new Date(anchor.getFullYear(), anchor.getMonth(), 1);
  });

  const firstDay = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth(), 1);
  const start = new Date(firstDay);
  start.setDate(1 - firstDay.getDay());
  const calendarDays = Array.from({ length: 42 }, (_, index) => {
    const date = new Date(start);
    date.setDate(start.getDate() + index);
    return date;
  });
  // "Today" is the Asia/Kolkata date, wherever the guest's device is.
  const todayValue = todayInKolkata();
  const kolkataNow = kolkataToday();
  const thisMonth = new Date(kolkataNow.getFullYear(), kolkataNow.getMonth(), 1);

  return (
    <div onMouseDown={(e) => e.stopPropagation()} onTouchStart={(e) => e.stopPropagation()} onClick={(e) => e.stopPropagation()} className={`rounded-3xl border border-slate-200 bg-white p-6 text-left shadow-2xl ${className}`}>
      {singleLabel ? (
        <div className="mx-auto mb-5 flex max-w-sm rounded-full bg-slate-100 p-1 text-center text-sm font-semibold">
          <span className="flex-1 rounded-full bg-white px-4 py-2 shadow-sm">{singleLabel}</span>
        </div>
      ) : (
        <div className="mx-auto mb-5 flex max-w-sm rounded-full bg-slate-100 p-1 text-center text-sm font-semibold">
          <span className={`flex-1 rounded-full px-4 py-2 ${target === 'checkIn' ? 'bg-white shadow-sm' : 'text-slate-500'}`}>
            Check-in
          </span>
          <span className={`flex-1 rounded-full px-4 py-2 ${target === 'checkOut' ? 'bg-white shadow-sm' : 'text-slate-500'}`}>
            Check-out
          </span>
        </div>
      )}
      <div className="mb-4 flex items-center justify-between">
        <button
          type="button"
          aria-label="Previous month"
          disabled={calendarMonth <= thisMonth}
          onClick={() => setCalendarMonth(new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() - 1, 1))}
          className="rounded-full px-3 py-1 text-xl text-slate-600 disabled:opacity-20"
        >
          ‹
        </button>
        <h3 className="text-lg font-bold text-slate-800">
          {calendarMonth.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}
        </h3>
        <button
          type="button"
          aria-label="Next month"
          onClick={() => setCalendarMonth(new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() + 1, 1))}
          className="rounded-full px-3 py-1 text-xl text-slate-600"
        >
          ›
        </button>
      </div>
      <div className="grid grid-cols-7 gap-y-2 text-center text-sm">
        {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((day, index) => (
          <span key={`${day}-${index}`} className="py-1 font-semibold text-slate-500">{day}</span>
        ))}
        {calendarDays.map((date) => {
          const value = [
            date.getFullYear(),
            String(date.getMonth() + 1).padStart(2, '0'),
            String(date.getDate()).padStart(2, '0'),
          ].join('-');
          const booked = isBookedNight(value, bookedRanges);
          // Check-in can't start on an occupied night; check-out can't
          // span one. Checking out on the next guest's check-in day
          // (back-to-back) stays allowed.
          const crossesBooked = target === 'checkOut' && checkIn
            && rangeCrossesBooked(checkIn, value, bookedRanges);
          const disabled = value < todayValue
            || (target === 'checkIn' && booked)
            || (target === 'checkOut' && (!checkIn || value <= checkIn || crossesBooked));
          const selected = value === checkIn || value === checkOut;
          const inRange = checkIn && checkOut && value > checkIn && value < checkOut;
          return (
            <button
              key={value}
              type="button"
              disabled={disabled || date.getMonth() !== calendarMonth.getMonth()}
              onTouchEnd={(e) => { e.preventDefault(); e.stopPropagation(); if (!disabled && date.getMonth() === calendarMonth.getMonth()) onSelect(value); }} onMouseDown={(e) => { e.preventDefault(); e.stopPropagation(); }} onClick={(e) => { e.preventDefault(); e.stopPropagation(); onSelect(value); }}
              title={booked ? 'Already booked' : undefined}
              aria-label={booked ? `${value} — already booked` : value}
              className={`mx-auto h-10 w-10 rounded-full text-sm ${
                selected
                  ? 'bg-rose-500 font-bold text-white'
                  : booked
                    ? 'bg-slate-100 text-slate-400 line-through decoration-slate-400'
                    : inRange
                      ? 'bg-rose-50 text-slate-700'
                      : 'text-slate-700 hover:bg-rose-50'
              } ${date.getMonth() !== calendarMonth.getMonth() ? 'invisible' : ''} disabled:cursor-not-allowed ${booked ? '' : 'disabled:opacity-30'}`}
            >
              {date.getDate()}
            </button>
          );
        })}
      </div>
    </div>
  );
};

export default CalendarPicker;
