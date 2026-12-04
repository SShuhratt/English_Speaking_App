import React, { useState, useEffect, useMemo } from 'react';
import AppLayout from '@/layouts/app-layout';
import { Head, useForm, router, usePage } from '@inertiajs/react';
import axios from 'axios';
import { store, destroy } from '@/routes/teacher/availability';
import {
    Clock,
    Calendar as CalendarIcon,
    Plus,
    Trash2,
    ChevronLeft,
    ChevronRight,
    X,
    Info,
    Sparkles,
    Check,
    AlertCircle,
    AlertTriangle,
    Loader2,
    User,
    Users,
    Repeat,
    ShieldCheck,
    Package,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { toast } from 'sonner';
import { useTranslation } from '@/hooks/use-translation';
import GoogleCalendarWarningBanner from '@/components/teachers/GoogleCalendarWarningBanner';
import TeacherPackagesManager from '@/components/teachers/TeacherPackagesManager';
import TeacherGroupSessionsManager, {
    type GroupSessionItem,
} from '@/components/teachers/TeacherGroupSessionsManager';

interface Props {
    availabilities: any[];
    appointments?: any[];
    packages?: any[];
    groupSessions?: GroupSessionItem[];
}

const translations = {
    en: {
        title: 'Availability',
        packagesTab: 'Conversation Packs',
        today: 'Today',
        day: 'Day',
        week: 'Week',
        createAvailability: 'Create Availability',
        myCalendars: 'My Calendars',
        singleDateOverride: 'Single Date Override',
        weeklyRecurring: 'Weekly Recurring',
        singleDate: 'Single Date',
        recurringWeekly: 'Recurring Weekly',
        minSlots: 'min',
        chooseDatePicker: 'Choose Date',
        hideDatePicker: 'Hide Calendar',
        save: 'Save',
        cancel: 'Cancel',
        deleteAvailability: 'Delete Availability',
        addAvailability: 'Add Availability',
        availabilityType: 'Availability Type',
        startTime: 'Start Time',
        endTime: 'End Time',
        slotDuration: 'Slot Duration',
        confirmDelete: 'Are you sure you want to delete this availability?',
        deleteSuccess: 'Availability deleted successfully.',
        saveSuccess: 'Availability saved successfully.',
        every: 'Every',
        mon: 'M',
        tue: 'T',
        wed: 'W',
        thu: 'T',
        fri: 'F',
        sat: 'S',
        sun: 'S',
        weeksShort: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
        months: [
            'January',
            'February',
            'March',
            'April',
            'May',
            'June',
            'July',
            'August',
            'September',
            'October',
            'November',
            'December',
        ],
        typeSingleDate: 'Single Date Availability',
        typeWeeklyRecurring: 'Weekly Recurring Availability',
        dateDay: 'Date/Day:',
        timeRange: 'Time Range:',
        slotDurationLabel: 'Slot Duration:',
        minutesPerSession: 'minutes per session',
        saving: 'Saving...',
        slotDurationAll: 'All time',
        slotDurationCustom: 'Custom...',
        enterMinutes: 'Enter minutes',
        deleteRangeTitle: 'Delete specific time range',
        deleteRangeButton: 'Delete Selected Range',
        deleteRangeDesc: 'Select a sub-range within this block to remove it.',
        confirmDeleteRange:
            'Are you sure you want to delete this specific time range?',
        editAvailability: 'Edit Availability',
        updateAvailability: 'Update Availability',
        updateSuccess: 'Availability updated successfully.',
        updateError: 'Failed to update availability.',
        awaitingPayment: 'Awaiting for payment',
        booked: 'Booked',
        available: 'Available',
        expired: 'Expired',
        completed: 'Completed',
        statusLabel: 'Status',
        studentLabel: 'Student',
        topicsLabel: 'Topics',
        allDays: 'All 7 Days',
        weekdays: 'Weekdays (Mon–Fri)',
        weekends: 'Weekends (Sat–Sun)',
        selectDays: 'Select Days of the Week',
        dateRange: 'Date Range',
        startDate: 'Start Date',
        endDate: 'End Date',
        date: 'Date',
        recurringSchedule: 'Weekly Recurring Schedule',
        specificDates: 'Specific Date(s)',
        todayPastTimeNotice: 'For today, availability will automatically start from current time forward. Passed hours are skipped.',
        todayPassedNotice: "Today's selected time window has already passed. Schedule will apply to upcoming days.",
        selectAtLeastOneDay: 'Please select at least one day of the week.',
        removeSlot: 'Remove Slot',
        removeThisSlot: 'Remove this Slot',
        confirmRemoveSlot: 'Are you sure you want to remove this slot?',
        clearDay: 'Clear Day',
        clearDays: 'Clear Days...',
        clearDaysTitle: 'Clear Availability for Selected Days',
        clearDaysDesc: 'Select one or more days to completely remove their available slots.',
        clearDayConfirm: 'Are you sure you want to clear all availability for this day?',
        clearDaysConfirm: 'Are you sure you want to clear all availability for the selected days?',
        recurringScopeTitle: 'This availability is weekly recurring:',
        scopeDateOnly: 'Remove for this date only',
        scopeDateOnlyDesc: 'Keeps future weeks intact. This date will be marked as unavailable.',
        scopeAllWeeks: 'Remove from all upcoming weeks',
        scopeAllWeeksDesc: 'Permanently updates or removes your recurring weekly rule.',
        cannotRemoveBookedNotice: 'Booked appointments cannot be deleted automatically. You must cancel them first if needed.',
        singleSlotBookedNotice: 'This slot has an active booking. Please cancel or reschedule the booking first.',
        keepBookedLabel: 'Keep booked and awaiting-payment sessions (Recommended)',
        keepBookedDesc: "Unoccupied slots will be cleared while keeping students' booked or pending sessions safe.",
        bookingExpiredNotice: 'This booking expired because payment was not completed before the scheduled lesson time.',
        confirmRemoval: 'Confirm & Remove',
        removing: 'Removing...',
        editBlock: 'Edit Full Availability Block',
        dayClearedSuccess: 'Availability cleared successfully.',
        selectDaysToClear: 'Please select at least one day to clear.',
        selectAllWithSlots: 'Select all days with availability',
        deselectAll: 'Deselect all',
        noAvailabilityOnDay: 'No availability on this day',
        slotsCount: 'slots',
        selectedDays: 'Selected Days',
    },
    uz: {
        title: 'Bandlik jadvali',
        packagesTab: "Suhbat to'plamlari",
        today: 'Bugun',
        day: 'Kun',
        week: 'Hafta',
        createAvailability: "Bandlik qo'shish",
        myCalendars: 'Mening kalendarlarim',
        singleDateOverride: "Yagona kunlik o'zgarishlar",
        weeklyRecurring: 'Haftalik takrorlanuvchi',
        singleDate: 'Yagona kun',
        recurringWeekly: 'Haftalik takroriy',
        minSlots: 'daq',
        chooseDatePicker: 'Sana tanlash',
        hideDatePicker: 'Yashirish',
        save: 'Saqlash',
        cancel: 'Bekor qilish',
        deleteAvailability: "O'chirish",
        addAvailability: "Bandlik qo'shish",
        availabilityType: 'Turi',
        startTime: 'Boshlanish vaqti',
        endTime: 'Tugash vaqti',
        slotDuration: 'Slot davomiyligi',
        confirmDelete: "Ushbu bandlik vaqtini o'chirib tashlamoqchimisiz?",
        deleteSuccess: "Bandlik muvaffaqiyatli o'chirildi.",
        saveSuccess: 'Bandlik muvaffaqiyatli saqlandi.',
        every: 'Har',
        mon: 'D',
        tue: 'S',
        wed: 'Ch',
        thu: 'P',
        fri: 'J',
        sat: 'Sh',
        sun: 'Y',
        weeksShort: ['Dush', 'Sesh', 'Chor', 'Pay', 'Jum', 'Shan', 'Yak'],
        months: [
            'Yanvar',
            'Fevral',
            'Mart',
            'Aprel',
            'May',
            'Iyun',
            'Iyul',
            'Avgust',
            'Sentyabr',
            'Oktyabr',
            'Noyabr',
            'Dekabr',
        ],
        typeSingleDate: 'Yagona kunlik bandlik',
        typeWeeklyRecurring: 'Haftalik takrorlanuvchi bandlik',
        dateDay: 'Sana/Kun:',
        timeRange: "Vaqt oralig'i:",
        slotDurationLabel: 'Slot davomiyligi:',
        minutesPerSession: 'daqiqadan har bir dars uchun',
        saving: 'Saqlanmoqda...',
        slotDurationAll: 'Butun vaqt',
        slotDurationCustom: 'Boshqa...',
        enterMinutes: 'Daqiqalarni kiriting',
        deleteRangeTitle: "Tanlangan vaqt oralig'ini o'chirish",
        deleteRangeButton: "Tanlangan oralig'ni o'chirish",
        deleteRangeDesc:
            "Ushbu blok ichidan o'chirmoqchi bo'lgan oralig'ingizni tanlang.",
        confirmDeleteRange:
            "Ushbu tanlangan vaqt oralig'ini o'chirib tashlamoqchimisiz?",
        editAvailability: 'Tahrirlash',
        updateAvailability: 'Yangilash',
        updateSuccess: 'Bandlik muvaffaqiyatli yangilandi.',
        updateError: "Bandlikni yangilab bo'lmadi.",
        awaitingPayment: "To'lov kutilmoqda",
        booked: 'Band qilingan',
        available: "Bo'sh",
        expired: "Muddati o'tgan",
        completed: 'Bajarildi',
        statusLabel: 'Holat',
        studentLabel: 'Talaba',
        topicsLabel: 'Mavzular',
        allDays: 'Barcha 7 kun',
        weekdays: 'Ish kunlari (Dush–Jum)',
        weekends: 'Dam olish kunlari (Shan–Yak)',
        selectDays: 'Hafta kunlarini tanlang',
        dateRange: "Sana oralig'i",
        startDate: 'Boshlanish sanasi',
        endDate: 'Tugash sanasi',
        date: 'Sana',
        recurringSchedule: 'Haftalik takrorlanuvchi jadval',
        specificDates: 'Aniq sana(lar)',
        todayPastTimeNotice: "Bugungi kun uchun o'tib ketgan soatlar avtomatik o'tkazib yuborilib, joriy vaqtdan boshlanadi.",
        todayPassedNotice: "Bugungi tanlangan vaqt oralig'i o'tib bo'ldi. Jadval kelgusi kunlarga qo'llaniladi.",
        selectAtLeastOneDay: 'Iltimos, haftaning kamida bitta kunini tanlang.',
        removeSlot: "Slotni o'chirish",
        removeThisSlot: "Ushbu slotni o'chirish",
        confirmRemoveSlot: "Ushbu slotni o'chirib tashlamoqchimisiz?",
        clearDay: 'Kunni tozalash',
        clearDays: 'Kunlarni tozalash...',
        clearDaysTitle: 'Tanlangan kunlar bandligini tozalash',
        clearDaysDesc: "Bo'sh slotlarni butunlay o'chirish uchun bir yoki bir nechta kunni tanlang.",
        clearDayConfirm: "Ushbu kundagi barcha bandlikni o'chirib tashlamoqchimisiz?",
        clearDaysConfirm: "Tanlangan kunlardagi barcha bandlikni o'chirib tashlamoqchimisiz?",
        recurringScopeTitle: 'Ushbu bandlik haftalik takrorlanadi:',
        scopeDateOnly: "Faqat shu sana uchun o'chirish",
        scopeDateOnlyDesc: "Kelgusi haftalarga ta'sir qilmaydi. Faqat shu sana uchun bo'sh vaqt olib tashlanadi.",
        scopeAllWeeks: "Barcha kelgusi haftalardan o'chirish",
        scopeAllWeeksDesc: "Haftalik takrorlanuvchi qoidangizni butunlay o'chiradi yoki yangilaydi.",
        cannotRemoveBookedNotice: "Band qilingan darslar avtomatik o'chirilmaydi. Zarur bo'lsa, avval ularni bekor qiling.",
        singleSlotBookedNotice: "Ushbu slotda dars mavjud. Avval darsni bekor qilishingiz yoki boshqa vaqtga ko'chirishingiz kerak.",
        keepBookedLabel: "Band qilingan va to'lov kutilayotgan darslarni saqlab qolish (Tavsiya etiladi)",
        keepBookedDesc: "Talabalarning band qilingan darslarini saqlagan holda faqat bo'sh vaqtlar tozalanadi.",
        bookingExpiredNotice: "Dars vaqtigacha to'lov amalga oshirilmaganligi sababli ushbu dars muddati tugadi.",
        confirmRemoval: "Tasdiqlash va o'chirish",
        removing: "O'chirilmoqda...",
        editBlock: "To'liq bandlik blokini tahrirlash",
        dayClearedSuccess: 'Bandlik muvaffaqiyatli tozalandi.',
        selectDaysToClear: 'Tozalash uchun kamida bitta kunni tanlang.',
        selectAllWithSlots: 'Bandligi bor kunlarni tanlash',
        deselectAll: 'Barchasini bekor qilish',
        noAvailabilityOnDay: 'Ushbu kunda bandlik mavjud emas',
        slotsCount: 'ta slot',
        selectedDays: 'Tanlangan kunlar',
    },
    ru: {
        title: 'График доступности',
        packagesTab: 'Пакеты разговоров',
        today: 'Сегодня',
        day: 'День',
        week: 'Неделя',
        createAvailability: 'Добавить доступность',
        myCalendars: 'Мои календари',
        singleDateOverride: 'Разовые изменения',
        weeklyRecurring: 'Еженедельно повторяющиеся',
        singleDate: 'Разово',
        recurringWeekly: 'Еженедельно',
        minSlots: 'мин',
        chooseDatePicker: 'Выбрать дату',
        hideDatePicker: 'Скрыть',
        save: 'Сохранить',
        cancel: 'Отмена',
        deleteAvailability: 'Удалить доступность',
        addAvailability: 'Добавить доступность',
        availabilityType: 'Тип доступности',
        startTime: 'Время начала',
        endTime: 'Время окончания',
        slotDuration: 'Длительность слота',
        confirmDelete: 'Вы уверены, что хотите удалить эту доступность?',
        deleteSuccess: 'Доступность успешно удалена.',
        saveSuccess: 'Доступность успешно сохранена.',
        every: 'Каждый',
        mon: 'П',
        tue: 'В',
        wed: 'С',
        thu: 'Ч',
        fri: 'П',
        sat: 'С',
        sun: 'В',
        weeksShort: ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'],
        months: [
            'Январь',
            'Февраль',
            'Март',
            'Апрель',
            'Май',
            'Июнь',
            'Июль',
            'Август',
            'Сентябрь',
            'Октябрь',
            'Ноябрь',
            'Декабрь',
        ],
        typeSingleDate: 'Разовая доступность',
        typeWeeklyRecurring: 'Еженедельная доступность',
        dateDay: 'Дата/День:',
        timeRange: 'Интервал:',
        slotDurationLabel: 'Длительность слота:',
        minutesPerSession: 'минут на занятие',
        saving: 'Сохранение...',
        slotDurationAll: 'Всё время',
        slotDurationCustom: 'Другое...',
        enterMinutes: 'Введите минуты',
        deleteRangeTitle: 'Удалить временной интервал',
        deleteRangeButton: 'Удалить выбранный интервал',
        deleteRangeDesc:
            'Выберите подинтервал внутри этого блока, чтобы удалить его.',
        confirmDeleteRange:
            'Вы уверены, что хотите удалить этот конкретный временной интервал?',
        editAvailability: 'Редактировать',
        updateAvailability: 'Обновить',
        updateSuccess: 'Доступность успешно обновлена.',
        updateError: 'Не удалось обновить доступность.',
        awaitingPayment: 'Ожидается оплата',
        booked: 'Забронировано',
        available: 'Свободно',
        expired: 'Истекло',
        completed: 'Завершено',
        statusLabel: 'Статус',
        studentLabel: 'Студент',
        topicsLabel: 'Темы',
        allDays: 'Все 7 дней',
        weekdays: 'Будние (Пн–Пт)',
        weekends: 'Выходные (Сб–Вс)',
        selectDays: 'Выберите дни недели',
        dateRange: 'Диапазон дат',
        startDate: 'Дата начала',
        endDate: 'Дата окончания',
        date: 'Дата',
        recurringSchedule: 'Еженедельное расписание',
        specificDates: 'Конкретные даты',
        todayPastTimeNotice: 'На сегодня слоты начнутся с текущего времени. Прошедшие часы будут пропущены.',
        todayPassedNotice: 'Выбранное время на сегодня уже прошло. Расписание применится к будущим дням.',
        selectAtLeastOneDay: 'Пожалуйста, выберите хотя бы один день недели.',
        removeSlot: 'Удалить слот',
        removeThisSlot: 'Удалить этот слот',
        confirmRemoveSlot: 'Вы уверены, что хотите удалить этот слот?',
        clearDay: 'Очистить день',
        clearDays: 'Очистить дни...',
        clearDaysTitle: 'Очистить доступность для выбранных дней',
        clearDaysDesc: 'Выберите один или несколько дней, чтобы полностью удалить доступные слоты.',
        clearDayConfirm: 'Вы уверены, что хотите очистить всю доступность на этот день?',
        clearDaysConfirm: 'Вы уверены, что хотите очистить доступность для выбранных дней?',
        recurringScopeTitle: 'Это расписание является еженедельно повторяющимся:',
        scopeDateOnly: 'Удалить только для этой даты',
        scopeDateOnlyDesc: 'Будущие недели останутся без изменений. Только эта дата станет недоступной.',
        scopeAllWeeks: 'Удалить для всех предстоящих недель',
        scopeAllWeeksDesc: 'Полностью удаляет или обновляет повторяющееся еженедельное правило.',
        cannotRemoveBookedNotice: 'Забронированные занятия не удаляются автоматически. При необходимости сначала отмените их.',
        singleSlotBookedNotice: 'В этом слоте есть бронирование. Сначала отмените или перенесите урок.',
        keepBookedLabel: 'Сохранить забронированные и ожидающие оплаты уроки (Рекомендуется)',
        keepBookedDesc: 'Свободные слоты будут очищены, а уроки учеников останутся нетронутыми.',
        bookingExpiredNotice: 'Срок действия этой брони истек, так как оплата не была завершена до начала урока.',
        confirmRemoval: 'Подтвердить и удалить',
        removing: 'Удаление...',
        editBlock: 'Редактировать весь блок доступности',
        dayClearedSuccess: 'Доступность успешно очищена.',
        selectDaysToClear: 'Пожалуйста, выберите хотя бы один день для очистки.',
        selectAllWithSlots: 'Выбрать все дни с доступностью',
        deselectAll: 'Снять выбор со всех',
        noAvailabilityOnDay: 'На этот день нет доступности',
        slotsCount: 'слотов',
        selectedDays: 'Выбранные дни',
    },
};

const ALL_DAYS = [
    'monday',
    'tuesday',
    'wednesday',
    'thursday',
    'friday',
    'saturday',
    'sunday',
] as const;

const WEEKDAYS = [
    'monday',
    'tuesday',
    'wednesday',
    'thursday',
    'friday',
] as const;

const WEEKENDS = ['saturday', 'sunday'] as const;

const daysMap = {
    en: {
        monday: 'Monday',
        tuesday: 'Tuesday',
        wednesday: 'Wednesday',
        thursday: 'Thursday',
        friday: 'Friday',
        saturday: 'Saturday',
        sunday: 'Sunday',
    },
    uz: {
        monday: 'Dushanba',
        tuesday: 'Seshanba',
        wednesday: 'Chorshanba',
        thursday: 'Payshanba',
        friday: 'Juma',
        saturday: 'Shanba',
        sunday: 'Yakshanba',
    },
    ru: {
        monday: 'Понедельник',
        tuesday: 'Вторник',
        wednesday: 'Среда',
        thursday: 'Четверг',
        friday: 'Пятница',
        saturday: 'Суббота',
        sunday: 'Воскресенье',
    },
};

const localeMap = {
    en: 'en-US',
    uz: 'uz-UZ',
    ru: 'ru-RU',
};

const DAY_NAMES_BY_INDEX = [
    'sunday',
    'monday',
    'tuesday',
    'wednesday',
    'thursday',
    'friday',
    'saturday',
] as const;

const tashkentFormatter = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Tashkent',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
});

const parseDateCache = new Map<string, Date>();

export function parseUtcDate(dateStr: string): Date {
    if (!dateStr) return new Date();
    const cached = parseDateCache.get(dateStr);
    if (cached) return new Date(cached.getTime());

    let d: Date;
    if (
        !dateStr.endsWith('Z') &&
        !dateStr.includes('+') &&
        !/-\d{2}:\d{2}$/.test(dateStr)
    ) {
        d = new Date(dateStr.replace(' ', 'T') + 'Z');
    } else {
        d = new Date(dateStr);
    }

    try {
        const parts = tashkentFormatter.formatToParts(d);
        const getPart = (type: string) =>
            parts.find((p) => p.type === type)?.value || '0';
        const year = parseInt(getPart('year'), 10);
        const month = parseInt(getPart('month'), 10) - 1;
        const day = parseInt(getPart('day'), 10);
        let hour = parseInt(getPart('hour'), 10);
        if (hour === 24) hour = 0;
        const minute = parseInt(getPart('minute'), 10);
        const second = parseInt(getPart('second'), 10);
        const parsed = new Date(year, month, day, hour, minute, second);

        if (parseDateCache.size > 2000) {
            parseDateCache.clear();
        }
        parseDateCache.set(dateStr, parsed);
        return new Date(parsed.getTime());
    } catch {
        return d;
    }
}

export function formatDateString(date: Date): string {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
}

export function getWeekdayName(date: Date): string {
    return DAY_NAMES_BY_INDEX[date.getDay()];
}

export default function Availability({
    availabilities,
    appointments = [],
    packages = [],
    groupSessions = [],
}: Props) {
    const { auth } = usePage<any>().props;
    const { locale } = useTranslation();
    const lang = (
        locale === 'en' || locale === 'uz' || locale === 'ru' ? locale : 'en'
    ) as 'en' | 'uz' | 'ru';

    const t = translations[lang];

    const [mainTab, setMainTab] = useState<'calendar' | 'packages' | 'groups'>(() => {
        if (typeof window !== 'undefined') {
            const tab = new URLSearchParams(window.location.search).get('tab');
            if (tab === 'groups' || tab === 'packages') return tab;
        }
        return 'calendar';
    });
    const [view, setView] = useState<'day' | 'week'>('week');
    const [selectedDate, setSelectedDate] = useState(new Date());
    const [currentDate, setCurrentDate] = useState(new Date()); // Month focus for sidebar mini-calendar
    const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
    const [createModalKind, setCreateModalKind] = useState<'one_on_one' | 'group'>('one_on_one');
    const [calGroupTitle, setCalGroupTitle] = useState('');
    const [calGroupTopic, setCalGroupTopic] = useState('');
    const [calGroupLevel, setCalGroupLevel] = useState('B1-B2');
    const [calGroupCustomLevel, setCalGroupCustomLevel] = useState('');
    const [calGroupStartAt, setCalGroupStartAt] = useState('');
    const [calGroupDuration, setCalGroupDuration] = useState('60');
    const [calGroupSeats, setCalGroupSeats] = useState('5');
    const [calGroupPrice, setCalGroupPrice] = useState('50000');
    const [calGroupSubmitting, setCalGroupSubmitting] = useState(false);
    const [calGroupError, setCalGroupError] = useState('');
    const [selectedEvent, setSelectedEvent] = useState<any | null>(null);
    const [selectedSlotDetail, setSelectedSlotDetail] = useState<any | null>(
        null,
    );

    // Deletion confirmation state (Option C & accidental deletion prevention)
    type ConfirmDeleteTarget =
        | {
              type: 'slot';
              avail: any;
              dateStr: string;
              timeLabel: string;
              startTime: string;
              endTime: string;
          }
        | {
              type: 'range';
              avail: any;
              dateStr: string;
              rangeStart: string;
              rangeEnd: string;
          }
        | {
              type: 'block';
              avail: any;
              dateStr: string;
          }
        | {
              type: 'clear_day';
              dateStr: string;
              dayLabel: string;
              hasRecurring: boolean;
          }
        | {
              type: 'clear_days';
              dates: string[];
              hasRecurring: boolean;
          };

    const [deleteTarget, setDeleteTarget] =
        useState<ConfirmDeleteTarget | null>(null);
    const [deleteScope, setDeleteScope] = useState<'date_only' | 'all_weeks'>(
        'date_only',
    );
    const [isDeleting, setIsDeleting] = useState(false);
    const [keepBookedSessions, setKeepBookedSessions] = useState<boolean>(true);

    // Clear Days bulk modal state
    const [isClearDaysModalOpen, setIsClearDaysModalOpen] = useState(false);
    const [selectedDaysToClear, setSelectedDaysToClear] = useState<string[]>([]);

    // Calendar visibility toggles
    const [showCustom, setShowCustom] = useState(true);
    const [showRecurring, setShowRecurring] = useState(true);

    const [isCustomDuration, setIsCustomDuration] = useState(false);
    const [customMinutes, setCustomMinutes] = useState('30');

    useEffect(() => {
        if (!isCreateModalOpen) {
            setIsCustomDuration(false);
            setCustomMinutes('30');
        }
    }, [isCreateModalOpen]);

    const handleSlotDurationChange = (val: string) => {
        if (val === 'custom') {
            setIsCustomDuration(true);
            setData('slot_duration', parseInt(customMinutes) || 30);
        } else {
            setIsCustomDuration(false);
            setData('slot_duration', parseInt(val));
        }
    };

    const handleCustomMinutesChange = (val: string) => {
        setCustomMinutes(val);
        setData('slot_duration', parseInt(val) || 0);
    };

    // Live clock for red line indicator
    const [nowTime, setNowTime] = useState(new Date());
    useEffect(() => {
        const timer = setInterval(() => setNowTime(new Date()), 60000);
        return () => clearInterval(timer);
    }, []);

    const year = currentDate.getFullYear();
    const month = currentDate.getMonth();

    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const firstDayIndex = (new Date(year, month, 1).getDay() + 6) % 7; // Monday-first index

    const miniCalDays: (Date | null)[] = [];
    for (let i = 0; i < firstDayIndex; i++) {
        miniCalDays.push(null);
    }
    for (let i = 1; i <= daysInMonth; i++) {
        miniCalDays.push(new Date(year, month, i));
    }

    const prevMonth = () => {
        setCurrentDate(new Date(year, month - 1, 1));
    };

    const nextMonth = () => {
        setCurrentDate(new Date(year, month + 1, 1));
    };

    const [isEditing, setIsEditing] = useState(false);
    const [editData, setEditData] = useState<{
        type: string;
        day_of_week: string;
        start_time: string;
        end_time: string;
        date: string;
        slot_duration: number;
    }>({
        type: 'custom',
        day_of_week: 'monday',
        start_time: '09:00',
        end_time: '17:00',
        date: '',
        slot_duration: 30,
    });

    useEffect(() => {
        if (selectedEvent) {
            setIsEditing(false);
            if (selectedEvent.type === 'custom') {
                const start = parseUtcDate(selectedEvent.start_at);
                const end = parseUtcDate(selectedEvent.end_at);
                setRangeStartVal(formatTimeForInput(start));
                setRangeEndVal(formatTimeForInput(end));
                setEditData({
                    type: 'custom',
                    day_of_week: getWeekdayName(start),
                    start_time: formatTimeForInput(start),
                    end_time: formatTimeForInput(end),
                    date: formatDateString(start),
                    slot_duration: selectedEvent.slot_duration ?? 30,
                });
            } else {
                const startStr = selectedEvent.start_time
                    ? selectedEvent.start_time.substring(0, 5)
                    : '';
                const endStr = selectedEvent.end_time
                    ? selectedEvent.end_time.substring(0, 5)
                    : '';
                setRangeStartVal(startStr);
                setRangeEndVal(endStr);
                setEditData({
                    type: 'recurring',
                    day_of_week: selectedEvent.day_of_week ?? 'monday',
                    start_time: startStr || '09:00',
                    end_time: endStr || '17:00',
                    date: formatDateString(selectedDate),
                    slot_duration: selectedEvent.slot_duration ?? 30,
                });
            }
        } else {
            setRangeStartVal('');
            setRangeEndVal('');
            setIsEditing(false);
        }
    }, [selectedEvent]);

    const handleUpdate = (e: React.FormEvent) => {
        e.preventDefault();
        if (!selectedEvent || !selectedEvent.id) return;

        let payload: any = {
            type: editData.type,
            slot_duration: Number(editData.slot_duration),
        };

        if (editData.type === 'recurring') {
            payload.day_of_week = editData.day_of_week;
            payload.start_time = editData.start_time;
            payload.end_time = editData.end_time;
        } else {
            const [startHour, startMin] = editData.start_time
                .split(':')
                .map(Number);
            const [endHour, endMin] = editData.end_time.split(':').map(Number);
            const [year, month, day] = editData.date.split('-').map(Number);

            const startLocal = new Date(
                year,
                month - 1,
                day,
                startHour,
                startMin,
                0,
                0,
            );
            const endLocal = new Date(
                year,
                month - 1,
                day,
                endHour,
                endMin,
                0,
                0,
            );
            if (endLocal <= startLocal) {
                endLocal.setDate(endLocal.getDate() + 1);
            }

            payload.start_at = startLocal.toISOString();
            payload.end_at = endLocal.toISOString();
        }

        router.put(`/teacher/availability/${selectedEvent.id}`, payload, {
            onSuccess: () => {
                toast.success(t.updateSuccess);
                setSelectedEvent(null);
                setIsEditing(false);
            },
            onError: (errors: any) => {
                const msg =
                    errors.range ||
                    errors.start_at ||
                    errors.start_time ||
                    errors.end_time ||
                    errors.message ||
                    t.updateError;
                toast.error(msg);
            },
        });
    };


    const [rangeStartVal, setRangeStartVal] = useState('');
    const [rangeEndVal, setRangeEndVal] = useState('');

    const formatTimeForInput = (date: Date) => {
        const h = String(date.getHours()).padStart(2, '0');
        const m = String(date.getMinutes()).padStart(2, '0');
        return `${h}:${m}`;
    };

    const getTargetDateForRecurring = (dayOfWeek?: string) => {
        if (!dayOfWeek) return formatDateString(selectedDate);
        const weekDays = getWeekDays(selectedDate);
        const match = weekDays.find(
            (d) => getWeekdayName(d) === dayOfWeek.toLowerCase(),
        );
        return match ? formatDateString(match) : formatDateString(selectedDate);
    };

    const handleDeleteRange = () => {
        if (!selectedEvent || !selectedEvent.id) return;

        if (!rangeStartVal || !rangeEndVal) {
            toast.error('Please select both start and end time');
            return;
        }

        const dateStr =
            selectedEvent.type === 'custom' && selectedEvent.start_at
                ? formatDateString(parseUtcDate(selectedEvent.start_at))
                : getTargetDateForRecurring(selectedEvent.day_of_week);

        setDeleteScope('date_only');
        setKeepBookedSessions(true);
        setDeleteTarget({
            type: 'range',
            avail: selectedEvent,
            dateStr,
            rangeStart: rangeStartVal,
            rangeEnd: rangeEndVal,
        });
    };

    const handleOpenDeleteBlock = () => {
        if (!selectedEvent || !selectedEvent.id) return;

        const dateStr =
            selectedEvent.type === 'custom' && selectedEvent.start_at
                ? formatDateString(parseUtcDate(selectedEvent.start_at))
                : getTargetDateForRecurring(selectedEvent.day_of_week);

        setSelectedEvent(null);
        setDeleteScope('date_only');
        setKeepBookedSessions(true);
        setDeleteTarget({
            type: 'block',
            avail: selectedEvent,
            dateStr,
        });
    };

    const handleOpenDeleteSlot = (slot: any) => {
        const sH = String(slot.slotStart.getHours()).padStart(2, '0');
        const sM = String(slot.slotStart.getMinutes()).padStart(2, '0');
        const eH = String(slot.slotEnd.getHours()).padStart(2, '0');
        const eM = String(slot.slotEnd.getMinutes()).padStart(2, '0');
        const startTime = `${sH}:${sM}`;
        const endTime = `${eH}:${eM}`;
        const dateStr = formatDateString(slot.slotStart);

        setSelectedSlotDetail(null);
        setDeleteScope('date_only');
        setKeepBookedSessions(true);
        setDeleteTarget({
            type: 'slot',
            avail: slot.avail,
            dateStr,
            timeLabel: slot.timeLabel,
            startTime,
            endTime,
        });
    };

    const openClearDayModal = (day: Date) => {
        const dateStr = formatDateString(day);
        const dayName = getWeekdayName(day);
        const hasRecurring = availabilities.some(
            (a) =>
                a.type === 'recurring' &&
                a.day_of_week === dayName &&
                a.is_active !== false,
        );

        setDeleteScope('date_only');
        setKeepBookedSessions(true);
        setDeleteTarget({
            type: 'clear_day',
            dateStr,
            dayLabel: day.toLocaleDateString(localeMap[lang], {
                weekday: 'long',
                month: 'short',
                day: 'numeric',
            }),
            hasRecurring,
        });
    };

    const executeConfirmDelete = () => {
        if (!deleteTarget) return;
        setIsDeleting(true);

        if (deleteTarget.type === 'slot') {
            const payload: any = {
                delete_type: 'range',
                range_start: deleteTarget.startTime,
                range_end: deleteTarget.endTime,
                keep_booked: keepBookedSessions,
            };
            if (deleteTarget.avail.type === 'recurring') {
                payload.scope = deleteScope;
                payload.date = deleteTarget.dateStr;
            }
            router.delete(`/teacher/availability/${deleteTarget.avail.id}`, {
                data: payload,
                onSuccess: () => {
                    toast.success(t.deleteSuccess);
                    setDeleteTarget(null);
                    setSelectedSlotDetail(null);
                    setIsDeleting(false);
                },
                onError: (errs) => {
                    setIsDeleting(false);
                    toast.error(errs.range || 'Failed to remove slot');
                },
            });
        } else if (deleteTarget.type === 'range') {
            const payload: any = {
                delete_type: 'range',
                range_start: deleteTarget.rangeStart,
                range_end: deleteTarget.rangeEnd,
                keep_booked: keepBookedSessions,
            };
            if (deleteTarget.avail.type === 'recurring') {
                payload.scope = deleteScope;
                payload.date = deleteTarget.dateStr;
            }
            router.delete(`/teacher/availability/${deleteTarget.avail.id}`, {
                data: payload,
                onSuccess: () => {
                    toast.success(t.deleteSuccess);
                    setDeleteTarget(null);
                    setSelectedEvent(null);
                    setIsDeleting(false);
                },
                onError: (errs) => {
                    setIsDeleting(false);
                    toast.error(errs.range || 'Failed to delete time range');
                },
            });
        } else if (deleteTarget.type === 'block') {
            const payload: any = {
                keep_booked: keepBookedSessions,
            };
            if (deleteTarget.avail.type === 'recurring') {
                payload.scope = deleteScope;
                payload.date = deleteTarget.dateStr;
            }
            router.delete(`/teacher/availability/${deleteTarget.avail.id}`, {
                data: payload,
                onSuccess: () => {
                    toast.success(t.deleteSuccess);
                    setDeleteTarget(null);
                    setSelectedEvent(null);
                    setIsDeleting(false);
                },
                onError: (errs) => {
                    setIsDeleting(false);
                    toast.error(errs.range || 'Failed to delete availability');
                },
            });
        } else if (deleteTarget.type === 'clear_day') {
            router.post(
                '/teacher/availability/clear',
                {
                    date: deleteTarget.dateStr,
                    scope: deleteScope,
                    keep_booked: keepBookedSessions,
                },
                {
                    onSuccess: () => {
                        toast.success(t.dayClearedSuccess);
                        setDeleteTarget(null);
                        setIsDeleting(false);
                    },
                    onError: (errs) => {
                        setIsDeleting(false);
                        toast.error(errs.range || 'Failed to clear day availability');
                    },
                },
            );
        } else if (deleteTarget.type === 'clear_days') {
            router.post(
                '/teacher/availability/clear',
                {
                    dates: deleteTarget.dates,
                    scope: deleteScope,
                    keep_booked: keepBookedSessions,
                },
                {
                    onSuccess: () => {
                        toast.success(t.dayClearedSuccess);
                        setDeleteTarget(null);
                        setIsClearDaysModalOpen(false);
                        setIsDeleting(false);
                    },
                    onError: (errs) => {
                        setIsDeleting(false);
                        toast.error(errs.range || 'Failed to clear days availability');
                    },
                },
            );
        }
    };

    const getWeekDays = (date: Date) => {
        const currentDay = date.getDay();
        const distance = currentDay === 0 ? -6 : 1 - currentDay; // distance to Monday
        const monday = new Date(date);
        monday.setDate(date.getDate() + distance);

        const weekDays: Date[] = [];
        for (let i = 0; i < 7; i++) {
            const day = new Date(monday);
            day.setDate(monday.getDate() + i);
            weekDays.push(day);
        }
        return weekDays;
    };

    const {
        activeCustomByDate,
        blackoutsByDate,
        activeRecurringByDay,
    } = useMemo(() => {
        const activeCustom = new Map<string, any[]>();
        const blackouts = new Map<string, any[]>();
        const activeRecurring = new Map<string, any[]>();

        (availabilities || []).forEach((avail) => {
            if (avail.type === 'custom') {
                if (!avail.start_at) return;
                const localDate = parseUtcDate(avail.start_at);
                const dateStr = formatDateString(localDate);
                if (avail.is_active === false) {
                    const list = blackouts.get(dateStr) || [];
                    list.push({
                        ...avail,
                        startMs: parseUtcDate(avail.start_at).getTime(),
                        endMs: parseUtcDate(avail.end_at).getTime(),
                    });
                    blackouts.set(dateStr, list);
                } else {
                    const list = activeCustom.get(dateStr) || [];
                    list.push(avail);
                    activeCustom.set(dateStr, list);
                }
            } else if (avail.type === 'recurring') {
                if (avail.is_active !== false && avail.day_of_week) {
                    const dayKey = avail.day_of_week.toLowerCase();
                    const list = activeRecurring.get(dayKey) || [];
                    list.push(avail);
                    activeRecurring.set(dayKey, list);
                }
            }
        });

        return {
            activeCustomByDate: activeCustom,
            blackoutsByDate: blackouts,
            activeRecurringByDay: activeRecurring,
        };
    }, [availabilities]);

    const parsedAppointments = useMemo(() => {
        return (appointments || []).map((app: any) => ({
            raw: app,
            status: app.status,
            cancellation_reason: app.cancellation_reason,
            payment_status: app.payment_status,
            startMs: parseUtcDate(app.start_at).getTime(),
            endMs: parseUtcDate(app.end_at).getTime(),
            updatedMs: app.updated_at ? parseUtcDate(app.updated_at).getTime() : 0,
        }));
    }, [appointments]);

    const parsedGroupSessions = useMemo(() => {
        return (groupSessions || [])
            .filter((gs) => gs.status === 'scheduled' || gs.status === 'in_progress')
            .map((gs) => ({
                raw: gs,
                status: gs.status,
                startMs: parseUtcDate(gs.start_at).getTime(),
                endMs: parseUtcDate(gs.end_at).getTime(),
            }));
    }, [groupSessions]);

    const getAvailabilitiesForDate = (date: Date) => {
        const dateStr = formatDateString(date);
        const dayName = getWeekdayName(date);

        const customForDate = activeCustomByDate.get(dateStr) || [];
        const hasActiveCustomOnDate = customForDate.length > 0;

        if (hasActiveCustomOnDate) {
            return showCustom ? customForDate : [];
        }

        if (!showRecurring) return [];
        return activeRecurringByDay.get(dayName) || [];
    };

    const hasAvailability = (date: Date) => {
        const slots = getSlotsWithStatusForDate(date);
        return slots.some((s) => Boolean(s.avail));
    };

    const slotCache = useMemo(() => new Map<string, any[]>(), [
        availabilities,
        appointments,
        parsedGroupSessions,
        showCustom,
        showRecurring,
        nowTime,
    ]);

    const getSlotsWithStatusForDate = (colDate: Date) => {
        const dateStr = formatDateString(colDate);
        if (slotCache.has(dateStr)) {
            return slotCache.get(dateStr)!;
        }

        const avails = getAvailabilitiesForDate(colDate);
        const now = parseUtcDate(new Date().toISOString());
        const nowMs = now.getTime();
        const slotsList: any[] = [];

        // Inactive custom overrides (blackout windows for specific dates)
        const blackouts = blackoutsByDate.get(dateStr) || [];

        avails.forEach((avail) => {
            let startH = 9,
                startM = 0,
                endH = 17,
                endM = 0;
            if (avail.type === 'custom') {
                const sLocal = parseUtcDate(avail.start_at);
                const eLocal = parseUtcDate(avail.end_at);
                startH = sLocal.getHours();
                startM = sLocal.getMinutes();
                endH = eLocal.getHours();
                endM = eLocal.getMinutes();
                if (formatDateString(sLocal) !== dateStr) {
                    startH = 0;
                    startM = 0;
                }
                if (formatDateString(eLocal) !== dateStr) {
                    endH = 24;
                    endM = 0;
                }
            } else {
                const [sh, sm] = (avail.start_time || '09:00')
                    .split(':')
                    .map(Number);
                const [eh, em] = (avail.end_time || '17:00')
                    .split(':')
                    .map(Number);
                startH = sh;
                startM = sm;
                endH = eh;
                endM = em;
            }

            const slotDur =
                avail.slot_duration && avail.slot_duration > 0
                    ? avail.slot_duration
                    : 30;
            let currMinutes = startH * 60 + startM;
            const endMinutes = endH * 60 + endM;

            while (currMinutes + slotDur <= endMinutes) {
                const sH = Math.floor(currMinutes / 60);
                const sM = currMinutes % 60;
                const eH = Math.floor((currMinutes + slotDur) / 60);
                const eM = (currMinutes + slotDur) % 60;

                const slotStart = new Date(
                    colDate.getFullYear(),
                    colDate.getMonth(),
                    colDate.getDate(),
                    sH,
                    sM,
                    0,
                );
                const slotEnd = new Date(
                    colDate.getFullYear(),
                    colDate.getMonth(),
                    colDate.getDate(),
                    eH,
                    eM,
                    0,
                );
                const sStartMs = slotStart.getTime();
                const sEndMs = slotEnd.getTime();

                // Check if this slot overlaps with any blackout custom record
                const isBlackedOut = blackouts.some((b) => {
                    return b.startMs < sEndMs && b.endMs > sStartMs;
                });

                if (isBlackedOut) {
                    currMinutes += slotDur;
                    continue;
                }

                const matchingParsedApp = parsedAppointments.find((app) => {
                    if (app.status === 'cancelled') {
                        if (
                            app.cancellation_reason ===
                            'Conversation time expired without payment'
                        ) {
                            // Keep matching expired bookings so they render as expired on the schedule
                        } else {
                            const cancelledAtMs = app.updatedMs || nowMs;
                            if (cancelledAtMs <= app.startMs) {
                                return false; // restored slot!
                            }
                        }
                    }
                    return app.startMs < sEndMs && app.endMs > sStartMs;
                });

                const matchingApp = matchingParsedApp ? matchingParsedApp.raw : null;

                const matchingGroup = !matchingApp
                    ? parsedGroupSessions.find(
                          (g) => g.startMs < sEndMs && g.endMs > sStartMs,
                      )
                    : undefined;

                let status = 'available';
                if (matchingApp) {
                    const isConvExpired = nowMs >= matchingParsedApp!.endMs;

                    if (
                        matchingApp.cancellation_reason ===
                            'Conversation time expired without payment' ||
                        ((matchingApp.payment_status === 'verifying' ||
                            matchingApp.status === 'pending' ||
                            matchingApp.status === 'accepted') &&
                            matchingApp.payment_status !== 'paid' &&
                            isConvExpired)
                    ) {
                        status = 'expired';
                    } else if (
                        matchingApp.payment_status === 'verifying' ||
                        matchingApp.status === 'pending'
                    ) {
                        status = 'awaiting_payment';
                    } else if (
                        matchingApp.status === 'accepted' ||
                        matchingApp.status === 'confirmed' ||
                        matchingApp.payment_status === 'paid'
                    ) {
                        if (nowMs >= sEndMs) {
                            status = 'completed';
                        } else {
                            status = 'booked';
                        }
                    }
                } else if (matchingGroup) {
                    status = 'group_session';
                } else {
                    // Omit unbooked past slots so the UI is not cluttered with expired badges
                    if (nowMs >= sStartMs) {
                        currMinutes += slotDur;
                        continue;
                    }
                    status = 'available';
                }

                const timeLabel = `${String(sH).padStart(2, '0')}:${String(sM).padStart(2, '0')} - ${String(eH).padStart(2, '0')}:${String(eM).padStart(2, '0')}`;

                slotsList.push({
                    id: `${avail.id}-${sH}-${sM}`,
                    avail,
                    startMinutes: currMinutes,
                    durationMinutes: slotDur,
                    slotStart,
                    slotEnd,
                    timeLabel,
                    status,
                    appointment: matchingApp || null,
                    groupSession: matchingGroup ? matchingGroup.raw : null,
                });

                currMinutes += slotDur;
            }
        });

        // Add group sessions scheduled outside open 1-on-1 availability blocks so they always show on calendar
        parsedGroupSessions.forEach((g) => {
            const gStart = new Date(g.startMs);
            if (formatDateString(gStart) !== dateStr) return;

            const alreadyShown = slotsList.some(
                (s) => s.groupSession?.id === g.raw.id,
            );
            if (alreadyShown) return;

            const sH = gStart.getHours();
            const sM = gStart.getMinutes();
            const gEnd = new Date(g.endMs);
            const eH = gEnd.getHours();
            const eM = gEnd.getMinutes();
            const timeLabel = `${String(sH).padStart(2, '0')}:${String(sM).padStart(2, '0')} - ${String(eH).padStart(2, '0')}:${String(eM).padStart(2, '0')}`;

            slotsList.push({
                id: `group-${g.raw.id}`,
                avail: null,
                startMinutes: sH * 60 + sM,
                durationMinutes: g.raw.duration_minutes || 60,
                slotStart: gStart,
                slotEnd: gEnd,
                timeLabel,
                status: 'group_session',
                appointment: null,
                groupSession: g.raw,
            });
        });

        slotCache.set(dateStr, slotsList);
        return slotsList;
    };

    // Form setup matching standard Inertia Form hook
    const { data, setData, post, processing, errors, reset, transform } = useForm<{
        type: 'recurring' | 'custom';
        day_of_week: string;
        days_of_week: string[];
        start_time: string;
        end_time: string;
        custom_mode: 'single' | 'range';
        date: string;
        start_date: string;
        end_date: string;
        slot_duration: number;
    }>({
        type: 'recurring',
        day_of_week: getWeekdayName(selectedDate),
        days_of_week: [...ALL_DAYS],
        start_time: '10:00',
        end_time: '21:00',
        custom_mode: 'single',
        date: formatDateString(selectedDate),
        start_date: formatDateString(selectedDate),
        end_date: formatDateString(
            new Date(selectedDate.getTime() + 6 * 24 * 60 * 60 * 1000),
        ),
        slot_duration: 30,
    });

    // Sync selectedDate with form date/day of week
    useEffect(() => {
        setData((prev) => ({
            ...prev,
            date: formatDateString(selectedDate),
            day_of_week: getWeekdayName(selectedDate),
            days_of_week:
                prev.days_of_week && prev.days_of_week.length > 0
                    ? prev.days_of_week
                    : [getWeekdayName(selectedDate)],
        }));
    }, [selectedDate]);

    const submit = (e: React.FormEvent) => {
        e.preventDefault();

        transform((currentData) => {
            if (currentData.type === 'recurring') {
                return {
                    type: 'recurring',
                    days_of_week:
                        currentData.days_of_week &&
                        currentData.days_of_week.length > 0
                            ? currentData.days_of_week
                            : [currentData.day_of_week],
                    start_time: currentData.start_time,
                    end_time: currentData.end_time,
                    slot_duration: currentData.slot_duration,
                } as any;
            }

            if (currentData.custom_mode === 'range') {
                return {
                    type: 'custom',
                    start_date: currentData.start_date,
                    end_date: currentData.end_date,
                    start_time: currentData.start_time,
                    end_time: currentData.end_time,
                    slot_duration: currentData.slot_duration,
                } as any;
            }

            return {
                type: 'custom',
                start_date: currentData.date,
                end_date: currentData.date,
                start_time: currentData.start_time,
                end_time: currentData.end_time,
                slot_duration: currentData.slot_duration,
            } as any;
        });

        post(store.url(), {
            onSuccess: () => {
                toast.success(t.saveSuccess);
                setIsCreateModalOpen(false);
            },
        });
    };

    const getPastTimeNotice = () => {
        const todayStr = formatDateString(nowTime);
        const currentH = nowTime.getHours();
        const currentM = nowTime.getMinutes();
        const nowTimeStr = `${String(currentH).padStart(2, '0')}:${String(currentM).padStart(2, '0')}`;

        let affectsToday = false;
        if (data.type === 'recurring') {
            const todayWeekday = getWeekdayName(nowTime);
            affectsToday = Boolean(data.days_of_week?.includes(todayWeekday));
        } else {
            if (data.custom_mode === 'range') {
                affectsToday = Boolean(
                    data.start_date &&
                        data.end_date &&
                        data.start_date <= todayStr &&
                        data.end_date >= todayStr,
                );
            } else {
                affectsToday = data.date === todayStr;
            }
        }

        if (!affectsToday) return null;

        if (data.start_time && data.end_time) {
            if (nowTimeStr >= data.end_time) {
                return {
                    type: 'passed',
                    message: t.todayPassedNotice,
                };
            }
            if (nowTimeStr > data.start_time) {
                return {
                    type: 'clamped',
                    message: t.todayPastTimeNotice,
                };
            }
        }
        return null;
    };

    const handleDelete = (id: string | number) => {
        handleOpenDeleteBlock();
    };

    const upcomingDaysList = useMemo(() => {
        if (!isClearDaysModalOpen) return [];
        const list: {
            dateStr: string;
            dayLabel: string;
            slotCount: number;
            hasRecurring: boolean;
        }[] = [];
        const today = new Date();
        for (let i = 0; i < 14; i++) {
            const d = new Date(
                today.getFullYear(),
                today.getMonth(),
                today.getDate() + i,
            );
            const dateStr = formatDateString(d);
            const dayName = getWeekdayName(d);
            const dayLabel = d.toLocaleDateString(localeMap[lang], {
                weekday: 'short',
                month: 'short',
                day: 'numeric',
            });
            const slots = getSlotsWithStatusForDate(d);
            const hasRecurring = Boolean(
                activeRecurringByDay.get(dayName)?.length,
            );
            list.push({
                dateStr,
                dayLabel,
                slotCount: slots.length,
                hasRecurring,
            });
        }
        return list;
    }, [
        isClearDaysModalOpen,
        availabilities,
        appointments,
        showCustom,
        showRecurring,
        lang,
        activeRecurringByDay,
    ]);

    const handleSelectAllDaysWithSlots = () => {
        const daysWithSlots = upcomingDaysList
            .filter((d) => d.slotCount > 0)
            .map((d) => d.dateStr);
        setSelectedDaysToClear(daysWithSlots);
    };

    const handleProceedClearSelectedDays = () => {
        if (selectedDaysToClear.length === 0) return;
        const hasAnyRecurring = selectedDaysToClear.some((dateStr) => {
            const item = upcomingDaysList.find((d) => d.dateStr === dateStr);
            return item ? item.hasRecurring : false;
        });

        setIsClearDaysModalOpen(false);
        setDeleteScope('date_only');
        setKeepBookedSessions(true);
        setDeleteTarget({
            type: 'clear_days',
            dates: selectedDaysToClear,
            hasRecurring: hasAnyRecurring,
        });
    };

    const handleGridClick = (
        e: React.MouseEvent<HTMLDivElement>,
        dateFocus: Date,
    ) => {
        if ((e.target as HTMLElement).closest('.availability-block')) {
            return; // click was on an event block, handled separately
        }
        const rect = e.currentTarget.getBoundingClientRect();
        const clickY = e.clientY - rect.top;
        const clickedHour = Math.floor(clickY / 60);

        const startHourStr = String(clickedHour).padStart(2, '0');
        const endHourStr = String(Math.min(23, clickedHour + 1)).padStart(
            2,
            '0',
        );

        setSelectedDate(dateFocus);
        const dayStr = formatDateString(dateFocus);
        const nextWeekDate = new Date(
            dateFocus.getTime() + 6 * 24 * 60 * 60 * 1000,
        );
        setData((prev) => ({
            ...prev,
            start_time: `${startHourStr}:00`,
            end_time: `${endHourStr}:00`,
            type: 'custom',
            custom_mode: 'single',
            date: dayStr,
            start_date: dayStr,
            end_date: formatDateString(nextWeekDate),
            day_of_week: getWeekdayName(dateFocus),
            days_of_week: [getWeekdayName(dateFocus)],
        }));
        setCreateModalKind('one_on_one');
        setCalGroupStartAt(`${dayStr}T${startHourStr}:00`);
        setCalGroupError('');
        setCalGroupPrice(String(Math.max(1000, Number(auth?.user?.teacher_profile?.price ?? 50000))));
        setIsCreateModalOpen(true);
    };

    const getBlockStyle = (avail: any, colDate: Date) => {
        let startHour = 9;
        let startMinute = 0;
        let endHour = 17;
        let endMinute = 0;

        if (avail.type === 'custom') {
            const startLocal = parseUtcDate(avail.start_at);
            const endLocal = parseUtcDate(avail.end_at);

            startHour = startLocal.getHours();
            startMinute = startLocal.getMinutes();

            if (formatDateString(startLocal) !== formatDateString(colDate)) {
                startHour = 0;
                startMinute = 0;
            }

            if (formatDateString(endLocal) !== formatDateString(colDate)) {
                endHour = 24;
                endMinute = 0;
            } else {
                endHour = endLocal.getHours();
                endMinute = endLocal.getMinutes();
            }
        } else {
            const [sh, sm] = avail.start_time.split(':').map(Number);
            const [eh, em] = avail.end_time.split(':').map(Number);
            startHour = sh;
            startMinute = sm;
            endHour = eh;
            endMinute = em;
        }

        const startDecimal = startHour + startMinute / 60;
        const endDecimal = endHour + endMinute / 60;
        const duration = Math.max(0.5, endDecimal - startDecimal); // Min height is 30 mins

        return {
            top: `${startDecimal * 60}px`,
            height: `${duration * 60}px`,
        };
    };

    const getEventTimeLabel = (avail: any) => {
        if (avail.type === 'custom') {
            const startLocal = parseUtcDate(avail.start_at);
            const endLocal = parseUtcDate(avail.end_at);
            return `${startLocal.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} - ${endLocal.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
        }
        return `${avail.start_time.substring(0, 5)} - ${avail.end_time.substring(0, 5)}`;
    };

    // Date navigation
    const navigateCalendar = (direction: 'prev' | 'next') => {
        const amount = view === 'day' ? 1 : 7;
        const nextDate = new Date(selectedDate);
        nextDate.setDate(
            selectedDate.getDate() + (direction === 'prev' ? -amount : amount),
        );
        setSelectedDate(nextDate);
        setCurrentDate(nextDate);
    };

    const setToday = () => {
        const today = new Date();
        setSelectedDate(today);
        setCurrentDate(today);
    };

    const currentTitleString = () => {
        if (view === 'day') {
            return selectedDate.toLocaleDateString(localeMap[lang], {
                month: 'long',
                day: 'numeric',
                year: 'numeric',
            });
        } else {
            const days = getWeekDays(selectedDate);
            const startMonth = days[0].toLocaleDateString(localeMap[lang], {
                month: 'short',
            });
            const endMonth = days[6].toLocaleDateString(localeMap[lang], {
                month: 'short',
            });
            const startYear = days[0].getFullYear();
            const endYear = days[6].getFullYear();

            if (startYear !== endYear) {
                return `${startMonth} ${startYear} – ${endMonth} ${endYear}`;
            }
            if (startMonth !== endMonth) {
                return `${startMonth} – ${endMonth} ${startYear}`;
            }
            return `${days[0].toLocaleDateString(localeMap[lang], { month: 'long' })} ${startYear}`;
        }
    };

    const handleOpenCreateModal = () => {
        const todayStr = formatDateString(new Date());
        const nextWeekDate = new Date(
            new Date().getTime() + 6 * 24 * 60 * 60 * 1000,
        );
        setData((prev) => ({
            ...prev,
            type: 'recurring',
            days_of_week: [...ALL_DAYS],
            day_of_week: getWeekdayName(new Date()),
            start_time: '10:00',
            end_time: '21:00',
            custom_mode: 'single',
            date: todayStr,
            start_date: todayStr,
            end_date: formatDateString(nextWeekDate),
            slot_duration: 30,
        }));
        setCreateModalKind('one_on_one');
        const tomorrowStr = formatDateString(
            new Date(new Date().getTime() + 24 * 60 * 60 * 1000),
        );
        setCalGroupStartAt(`${tomorrowStr}T19:00`);
        setCalGroupError('');
        setCalGroupPrice(String(Math.max(1000, Number(auth?.user?.teacher_profile?.price ?? 50000))));
        setIsCreateModalOpen(true);
    };

    const handleCreateCalendarGroupSession = async (e: React.FormEvent) => {
        e.preventDefault();
        setCalGroupError('');

        if (calGroupTitle.trim().length < 3) {
            setCalGroupError('Please enter a title (at least 3 characters).');
            return;
        }
        const durNum = Number(calGroupDuration);
        const seatsNum = Number(calGroupSeats);
        const priceNum = Number(calGroupPrice.replace(/\D/g, ''));

        if (!calGroupStartAt) {
            setCalGroupError('Please choose a start date and time (Asia/Tashkent UTC+5).');
            return;
        }
        if (durNum < 30 || durNum > 180) {
            setCalGroupError('Duration must be between 30 and 180 minutes.');
            return;
        }
        if (seatsNum < 2 || seatsNum > 20) {
            setCalGroupError('Max seats must be between 2 and 20.');
            return;
        }
        if (priceNum < 1000) {
            setCalGroupError('Price per seat must be at least 1,000 UZS.');
            return;
        }

        setCalGroupSubmitting(true);
        try {
            await axios.post('/teacher/group-sessions', {
                title: calGroupTitle.trim(),
                topic: calGroupTopic.trim() || null,
                target_level:
                    calGroupLevel === 'Custom'
                        ? calGroupCustomLevel.trim() || 'All Levels'
                        : calGroupLevel,
                start_at: calGroupStartAt,
                duration_minutes: durNum,
                max_seats: seatsNum,
                price_per_seat: priceNum,
            });
            toast.success('Group session created and overriding free 1-on-1 slots!');
            setIsCreateModalOpen(false);
            setCalGroupTitle('');
            setCalGroupTopic('');
            router.reload({
                only: ['groupSessions', 'appointments', 'availabilities', 'auth'],
            });
        } catch (err: any) {
            const firstErr =
                Object.values(err?.response?.data?.errors || {})[0] ||
                err?.response?.data?.message ||
                'Unable to schedule group session.';
            const msg = String(Array.isArray(firstErr) ? firstErr[0] : firstErr);
            setCalGroupError(msg);
            toast.error(msg);
        } finally {
            setCalGroupSubmitting(false);
        }
    };

    return (
        <>
            <Head title="Teacher Availability Scheduler" />
            <div className="flex min-h-[calc(100vh-4rem)] flex-1 animate-in flex-col bg-background duration-300 select-none fade-in md:h-[calc(100vh-4rem)] md:overflow-hidden">
                <GoogleCalendarWarningBanner className="m-4 shrink-0" />
                {/* Header (Toolbar) */}
                <div className="flex flex-col gap-3 border-b bg-card px-4 py-3 sm:px-6 md:flex-row md:items-center md:justify-between md:py-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-3 md:justify-start md:gap-6">
                        <div className="flex items-center gap-2.5">
                            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-brown text-white shadow-md shadow-brand-brown/20">
                                <CalendarIcon className="h-5 w-5" />
                            </div>
                            <span className="text-lg font-bold tracking-tight text-foreground sm:text-xl">
                                {t.title}
                            </span>
                        </div>

                        {/* Desktop Mode Switcher */}
                        <div className="hidden md:flex items-center gap-1 rounded-xl bg-muted/60 p-1 border">
                            <Button
                                variant={mainTab === 'calendar' ? 'secondary' : 'ghost'}
                                size="sm"
                                onClick={() => setMainTab('calendar')}
                                className={`rounded-lg font-semibold text-xs gap-1.5 ${mainTab === 'calendar' ? 'bg-background shadow-xs text-foreground' : 'text-muted-foreground'}`}
                            >
                                <CalendarIcon className="h-3.5 w-3.5" />
                                <span>{t.title}</span>
                            </Button>
                            <Button
                                variant={mainTab === 'packages' ? 'secondary' : 'ghost'}
                                size="sm"
                                onClick={() => setMainTab('packages')}
                                className={`rounded-lg font-semibold text-xs gap-1.5 ${mainTab === 'packages' ? 'bg-background shadow-xs text-indigo-600 dark:text-indigo-400' : 'text-muted-foreground'}`}
                            >
                                <Package className="h-3.5 w-3.5" />
                                <span>{t.packagesTab || 'Conversation Packs'}</span>
                                {packages && packages.length > 0 && (
                                    <span className="ml-1 rounded-full bg-indigo-100 dark:bg-indigo-950 px-1.5 py-0.2 text-[10px] font-bold text-indigo-700 dark:text-indigo-300">
                                        {packages.length}
                                    </span>
                                )}
                            </Button>
                            <Button
                                variant={mainTab === 'groups' ? 'secondary' : 'ghost'}
                                size="sm"
                                onClick={() => setMainTab('groups')}
                                className={`rounded-lg font-semibold text-xs gap-1.5 ${mainTab === 'groups' ? 'bg-background shadow-xs text-emerald-600 dark:text-emerald-400' : 'text-muted-foreground'}`}
                            >
                                <Users className="h-3.5 w-3.5" />
                                <span>Group Sessions</span>
                                {groupSessions && groupSessions.length > 0 && (
                                    <span className="ml-1 rounded-full bg-emerald-100 dark:bg-emerald-950 px-1.5 py-0.2 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                                        {groupSessions.length}
                                    </span>
                                )}
                            </Button>
                        </div>

                        {mainTab === 'calendar' && (
                            <div className="flex items-center gap-1.5 sm:gap-2">
                                <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={setToday}
                                    className="rounded-lg px-2.5 sm:px-4 font-medium text-xs sm:text-sm"
                                >
                                    {t.today}
                                </Button>
                                <div className="flex items-center">
                                    <Button
                                        variant="ghost"
                                        size="icon"
                                        onClick={() => navigateCalendar('prev')}
                                        className="h-8 w-8 rounded-lg"
                                    >
                                        <ChevronLeft className="h-4 w-4" />
                                    </Button>
                                    <Button
                                        variant="ghost"
                                        size="icon"
                                        onClick={() => navigateCalendar('next')}
                                        className="h-8 w-8 rounded-lg"
                                    >
                                        <ChevronRight className="h-4 w-4" />
                                    </Button>
                                </div>
                                <span className="ml-1 text-sm font-semibold text-foreground capitalize sm:ml-2 sm:text-lg">
                                    {currentTitleString()}
                                </span>
                            </div>
                        )}
                    </div>

                    {/* Mobile Mode Switcher */}
                    <div className="grid grid-cols-3 gap-1 rounded-xl bg-muted/60 p-1 border w-full md:hidden">
                        <Button
                            variant={mainTab === 'calendar' ? 'secondary' : 'ghost'}
                            size="sm"
                            onClick={() => setMainTab('calendar')}
                            className={`rounded-lg font-semibold text-xs gap-1.5 justify-center py-2 ${mainTab === 'calendar' ? 'bg-background shadow-xs text-foreground' : 'text-muted-foreground'}`}
                        >
                            <CalendarIcon className="h-3.5 w-3.5 shrink-0" />
                            <span className="truncate">{t.title}</span>
                        </Button>
                        <Button
                            variant={mainTab === 'packages' ? 'secondary' : 'ghost'}
                            size="sm"
                            onClick={() => setMainTab('packages')}
                            className={`rounded-lg font-semibold text-xs gap-1.5 justify-center py-2 ${mainTab === 'packages' ? 'bg-background shadow-xs text-indigo-600 dark:text-indigo-400' : 'text-muted-foreground'}`}
                        >
                            <Package className="h-3.5 w-3.5 shrink-0" />
                            <span className="truncate">{t.packagesTab || 'Conversation Packs'}</span>
                            {packages && packages.length > 0 && (
                                <span className="ml-1 rounded-full bg-indigo-100 dark:bg-indigo-950 px-1.5 py-0.2 text-[10px] font-bold text-indigo-700 dark:text-indigo-300">
                                    {packages.length}
                                </span>
                            )}
                        </Button>
                        <Button
                            variant={mainTab === 'groups' ? 'secondary' : 'ghost'}
                            size="sm"
                            onClick={() => setMainTab('groups')}
                            className={`rounded-lg font-semibold text-xs gap-1.5 justify-center py-2 ${mainTab === 'groups' ? 'bg-background shadow-xs text-emerald-600 dark:text-emerald-400' : 'text-muted-foreground'}`}
                        >
                            <Users className="h-3.5 w-3.5 shrink-0" />
                            <span className="truncate">Groups</span>
                        </Button>
                    </div>

                    {mainTab === 'calendar' && (
                        <div className="flex items-center gap-2 sm:gap-3">
                            {/* Clear Days Button */}
                            <Button
                                variant="outline"
                                size="sm"
                                onClick={() => {
                                    setSelectedDaysToClear([]);
                                    setIsClearDaysModalOpen(true);
                                }}
                                className="rounded-lg font-medium text-rose-600 border-rose-200 hover:bg-rose-50 hover:text-rose-700 dark:border-rose-900/50 dark:hover:bg-rose-950/30"
                            >
                                <Trash2 className="mr-1.5 h-3.5 w-3.5" />
                                {t.clearDays}
                            </Button>

                            {/* View Switcher */}
                            <div className="flex rounded-lg border bg-muted/30 p-1">
                                <Button
                                    variant={view === 'day' ? 'secondary' : 'ghost'}
                                    size="sm"
                                    onClick={() => setView('day')}
                                    className="rounded-md font-medium"
                                >
                                    {t.day}
                                </Button>
                                <Button
                                    variant={
                                        view === 'week' ? 'secondary' : 'ghost'
                                    }
                                    size="sm"
                                    onClick={() => setView('week')}
                                    className="rounded-md font-medium"
                                >
                                    {t.week}
                                </Button>
                            </div>
                        </div>
                    )}
                </div>

                {mainTab === 'packages' ? (
                    <div className="flex-1 overflow-y-auto p-6 max-w-7xl mx-auto w-full">
                        <TeacherPackagesManager
                            packages={packages || []}
                            hourlyRate={Number(auth?.user?.teacher_profile?.price ?? 0)}
                        />
                    </div>
                ) : mainTab === 'groups' ? (
                    <div className="flex-1 overflow-y-auto p-6 max-w-7xl mx-auto w-full">
                        <TeacherGroupSessionsManager
                            sessions={groupSessions || []}
                            preferredFormat={auth?.user?.teacher_profile?.preferred_session_format || 'one_on_one'}
                            defaultPrice={Number(auth?.user?.teacher_profile?.price ?? 50000)}
                            existingAppointments={appointments || []}
                            googleConnected={Boolean(auth?.user?.google_connected)}
                        />
                    </div>
                ) : (
                    <>

                {/* Main Workspace Layout */}
                <div
                    className={
                        view === 'day'
                            ? 'flex flex-1 flex-row md:overflow-hidden'
                            : 'flex flex-1 flex-col md:flex-row md:overflow-hidden'
                    }
                >
                    {/* Left Sidebar (Mini Cal, Create, Calendars toggles) */}
                    <div
                        className={
                            view === 'day'
                                ? 'flex w-[58%] flex-shrink-0 flex-col gap-3 border-r bg-card p-2 md:w-64 md:gap-6 md:p-4 md:overflow-y-auto'
                                : 'flex w-full flex-shrink-0 flex-col gap-3 border-b bg-card p-3 md:w-64 md:gap-6 md:border-r md:border-b-0 md:p-4 md:overflow-y-auto md:max-h-none'
                        }
                    >
                        {/* Sticky "+ Create Availability" Container on Mobile */}
                        <div className="sticky top-0 z-25 -mx-3 -mt-3 bg-card/95 px-3 py-2.5 backdrop-blur-md border-b md:border-b-0 md:static md:mx-0 md:mt-0 md:p-0 md:bg-transparent">
                            <Button
                                onClick={handleOpenCreateModal}
                                className="w-full justify-start gap-3 rounded-full border bg-white px-5 py-5 text-gray-800 shadow-md transition-all hover:bg-muted hover:shadow-lg dark:border-white/10 dark:bg-card dark:text-white dark:hover:bg-muted/30 md:py-6"
                            >
                                <Plus className="h-6 w-6 text-brand-brown dark:text-brand-yellow" />
                                <span className="text-sm font-semibold tracking-wide">
                                    {t.createAvailability}
                                </span>
                            </Button>
                        </div>

                        {/* Mini Calendar */}
                        <div className="flex flex-col gap-2">
                            <div className="flex items-center justify-between px-1">
                                <span className="text-sm font-semibold text-foreground capitalize">
                                    {t.months[month]} {year}
                                </span>
                                <div className="flex items-center">
                                    <Button
                                        variant="ghost"
                                        size="icon"
                                        onClick={prevMonth}
                                        className="h-7 w-7 rounded-lg"
                                    >
                                        <ChevronLeft className="h-3.5 w-3.5" />
                                    </Button>
                                    <Button
                                        variant="ghost"
                                        size="icon"
                                        onClick={nextMonth}
                                        className="h-7 w-7 rounded-lg"
                                    >
                                        <ChevronRight className="h-3.5 w-3.5" />
                                    </Button>
                                </div>
                            </div>

                            <div className="mb-1 grid grid-cols-7 gap-1 text-center text-[10px] font-bold text-muted-foreground uppercase">
                                {t.weeksShort.map((w, idx) => (
                                    <span key={idx}>{w.substring(0, 1)}</span>
                                ))}
                            </div>

                            <div className="grid grid-cols-7 gap-1">
                                {miniCalDays.map((day, idx) => {
                                    if (day === null) {
                                        return (
                                            <div
                                                key={`empty-${idx}`}
                                                className="aspect-square"
                                            ></div>
                                        );
                                    }

                                    const isSelected =
                                        formatDateString(day) ===
                                        formatDateString(selectedDate);
                                    const isToday =
                                        formatDateString(day) ===
                                        formatDateString(new Date());
                                    const hasSlots = hasAvailability(day);

                                    return (
                                        <button
                                            key={`day-${day.getTime()}`}
                                            onClick={() => {
                                                setSelectedDate(day);
                                                setCurrentDate(day);
                                            }}
                                            className={`relative flex aspect-square items-center justify-center rounded-full text-xs font-semibold transition-all ${
                                                isSelected
                                                    ? 'bg-brand-brown text-white shadow-sm'
                                                    : isToday
                                                      ? 'border border-brand-brown/20 bg-brand-lightblue text-brand-brown dark:bg-white/10 dark:text-brand-yellow'
                                                      : 'text-foreground hover:bg-muted'
                                            }`}
                                        >
                                            <span>{day.getDate()}</span>
                                            {hasSlots && (
                                                <span
                                                    className={`absolute bottom-0.5 h-1 w-1 rounded-full ${
                                                        isSelected
                                                            ? 'bg-white'
                                                            : 'bg-brand-brown dark:bg-brand-yellow'
                                                    }`}
                                                />
                                            )}
                                        </button>
                                    );
                                })}
                            </div>
                        </div>

                        {/* Calendar Toggles (My Calendars style) */}
                        <div className="flex flex-col gap-3 border-t pt-4">
                            <span className="text-xs font-bold tracking-wider text-muted-foreground uppercase">
                                {t.myCalendars}
                            </span>

                            <label className="group flex cursor-pointer items-center gap-3">
                                <input
                                    type="checkbox"
                                    checked={showCustom}
                                    onChange={(e) =>
                                        setShowCustom(e.target.checked)
                                    }
                                    className="h-4.5 w-4.5 rounded border-gray-300 text-emerald-600 focus:ring-emerald-500"
                                />
                                <span className="text-sm font-medium text-foreground transition-all group-hover:text-brand-brown">
                                    {t.singleDateOverride}
                                </span>
                            </label>

                            <label className="group flex cursor-pointer items-center gap-3">
                                <input
                                    type="checkbox"
                                    checked={showRecurring}
                                    onChange={(e) =>
                                        setShowRecurring(e.target.checked)
                                    }
                                    className="h-4.5 w-4.5 rounded border-gray-300 text-brand-brown focus:ring-brand-brown"
                                />
                                <span className="text-sm font-medium text-foreground transition-all group-hover:text-brand-brown">
                                    {t.weeklyRecurring}
                                </span>
                            </label>
                        </div>
                    </div>

                    {/* Timeline & Columns Workspace */}
                    <div
                        className={
                            view === 'day'
                                ? 'flex min-w-0 flex-1 flex-col border-t bg-muted/5 md:border-t-0 md:overflow-hidden'
                                : 'flex w-full min-w-0 flex-1 flex-col border-t bg-muted/5 md:w-auto md:border-t-0 md:overflow-hidden'
                        }
                    >
                        <div className="flex w-full min-w-0 flex-1 flex-col md:overflow-hidden">
                            {/* Status Legend Bar */}
                            <div className="flex flex-wrap items-center gap-2 border-b bg-card/60 p-2.5 px-4 text-xs">
                                <span className="mr-1 font-bold text-muted-foreground">
                                    Status Legend:
                                </span>
                                <div className="flex items-center gap-1.5 rounded-md border border-emerald-500 bg-emerald-500/20 px-2 py-0.5 font-bold text-emerald-900">
                                    <span className="h-2 w-2 rounded-full bg-emerald-600"></span>{' '}
                                    Available
                                </div>
                                <div className="flex items-center gap-1.5 rounded-md border border-amber-600 bg-amber-400 px-2 py-0.5 font-bold text-amber-950">
                                    <span className="h-2 w-2 rounded-full bg-amber-700"></span>{' '}
                                    Awaiting for payment
                                </div>
                                <div className="flex items-center gap-1.5 rounded-md border border-indigo-700 bg-indigo-950 px-2 py-0.5 font-bold text-white">
                                    <span className="h-2 w-2 rounded-full bg-indigo-400"></span>{' '}
                                    Booked
                                </div>
                                <div className="flex items-center gap-1.5 rounded-md border border-rose-400 bg-rose-500/15 px-2 py-0.5 font-bold text-rose-900">
                                    <Clock className="h-3 w-3 text-rose-600" />{' '}
                                    Expired
                                </div>
                                <div className="flex items-center gap-1.5 rounded-md border border-rose-800 bg-rose-600 px-2 py-0.5 font-bold text-white">
                                    <Check className="h-3 w-3 text-white" />{' '}
                                    Completed
                                </div>
                            </div>

                            {/* Day/Week header row */}
                            <div className="sticky top-0 z-20 flex border-b bg-card shadow-xs md:static md:shadow-none">
                                <div className="w-14 flex-shrink-0 border-r bg-card md:w-16"></div>
                                <div className="flex flex-1 overflow-hidden">
                                    {view === 'day' ? (
                                        <div className="flex flex-1 flex-col items-center py-2.5 text-center">
                                            <span className="text-xs font-bold tracking-wider text-muted-foreground uppercase">
                                                {selectedDate.toLocaleDateString(
                                                    localeMap[lang],
                                                    { weekday: 'short' },
                                                )}
                                            </span>
                                            <span
                                                className={`mt-1 flex h-9 w-9 items-center justify-center rounded-full text-xl font-bold ${
                                                    formatDateString(
                                                        selectedDate,
                                                    ) ===
                                                    formatDateString(new Date())
                                                        ? 'bg-brand-brown text-white shadow-md shadow-brand-brown/20'
                                                        : ''
                                                }`}
                                            >
                                                {selectedDate.getDate()}
                                            </span>
                                            {hasAvailability(selectedDate) && (
                                                <button
                                                    type="button"
                                                    onClick={(e) => {
                                                        e.stopPropagation();
                                                        openClearDayModal(selectedDate);
                                                    }}
                                                    className="mt-1 flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-semibold text-rose-600 transition-colors hover:bg-rose-50 dark:hover:bg-rose-950/30"
                                                    title={t.clearDay}
                                                >
                                                    <Trash2 className="h-3 w-3" />
                                                    <span>{t.clearDay}</span>
                                                </button>
                                            )}
                                        </div>
                                    ) : (
                                        getWeekDays(selectedDate).map(
                                            (day, idx) => {
                                                const isToday =
                                                    formatDateString(day) ===
                                                    formatDateString(
                                                        new Date(),
                                                    );
                                                const isSelected =
                                                    formatDateString(day) ===
                                                    formatDateString(
                                                        selectedDate,
                                                    );
                                                return (
                                                    <div
                                                        key={idx}
                                                        className="group flex min-w-[35px] flex-1 flex-col items-center border-r py-1 text-center last:border-r-0 md:min-w-[100px] md:py-2.5"
                                                    >
                                                        <span className="text-[9px] font-bold tracking-wider text-muted-foreground uppercase md:text-xs">
                                                            {day.toLocaleDateString(
                                                                localeMap[lang],
                                                                {
                                                                    weekday:
                                                                        'short',
                                                                },
                                                            )}
                                                        </span>
                                                        <button
                                                            onClick={() => {
                                                                setSelectedDate(
                                                                    day,
                                                                );
                                                                setCurrentDate(
                                                                    day,
                                                                );
                                                            }}
                                                            className={`mt-1 flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold transition-all md:h-8 md:w-8 md:text-lg ${
                                                                isToday
                                                                    ? 'bg-brand-brown text-white shadow-md shadow-brand-brown/20'
                                                                    : isSelected
                                                                      ? 'bg-brand-lightblue text-brand-brown'
                                                                      : 'text-foreground hover:bg-muted'
                                                            }`}
                                                        >
                                                            {day.getDate()}
                                                        </button>
                                                        {hasAvailability(day) && (
                                                            <button
                                                                type="button"
                                                                onClick={(e) => {
                                                                    e.stopPropagation();
                                                                    openClearDayModal(day);
                                                                }}
                                                                className="mt-1 flex items-center gap-1 rounded-md px-1 py-0.5 text-[10px] font-semibold text-rose-600 opacity-80 transition-all hover:bg-rose-50 hover:opacity-100 md:opacity-0 md:group-hover:opacity-100 dark:hover:bg-rose-950/30"
                                                                title={`${t.clearDay} (${day.toLocaleDateString(localeMap[lang], { weekday: 'short', month: 'short', day: 'numeric' })})`}
                                                            >
                                                                <Trash2 className="h-3 w-3" />
                                                                <span className="hidden md:inline">{t.clearDay}</span>
                                                            </button>
                                                        )}
                                                    </div>
                                                );
                                            },
                                        )
                                    )}
                                </div>
                            </div>

                            {/* Vertical Timeline Scroll Grid */}
                            <div className="relative flex flex-1 md:overflow-y-auto">
                                {/* Y-Axis Hours label */}
                                <div
                                    className="relative flex w-14 flex-shrink-0 flex-col border-r bg-card select-none md:w-16"
                                    style={{ height: '1440px' }}
                                >
                                    {Array.from({ length: 24 }).map(
                                        (_, hour) => (
                                            <div
                                                key={hour}
                                                className="absolute right-2 text-[9px] font-bold text-muted-foreground/70 md:right-3 md:text-[10px]"
                                                style={{
                                                    top: `${hour * 60 - 8}px`,
                                                }}
                                            >
                                                {hour === 0
                                                    ? '12 AM'
                                                    : hour === 12
                                                      ? '12 PM'
                                                      : hour > 12
                                                        ? `${hour - 12} PM`
                                                        : `${hour} AM`}
                                            </div>
                                        ),
                                    )}
                                </div>

                                {/* Main Content Columns Grid */}
                                <div
                                    className="relative flex-1"
                                    style={{ height: '1440px' }}
                                >
                                    {/* Horizontal grid line overlay */}
                                    <div className="pointer-events-none absolute inset-0">
                                        {Array.from({ length: 24 }).map(
                                            (_, hour) => (
                                                <div
                                                    key={hour}
                                                    className="absolute right-0 left-0 border-b border-muted-foreground/10"
                                                    style={{
                                                        top: `${hour * 60}px`,
                                                    }}
                                                ></div>
                                            ),
                                        )}
                                    </div>

                                    {/* Columns */}
                                    <div className="absolute inset-0 flex">
                                        {view === 'day' ? (
                                            <div
                                                className="relative h-full flex-1 cursor-pointer transition-colors hover:bg-brand-brown/5"
                                                onClick={(e) =>
                                                    handleGridClick(
                                                        e,
                                                        selectedDate,
                                                    )
                                                }
                                            >
                                                {/* Render 30-min Sub-slots with explicit status colors */}
                                                {getSlotsWithStatusForDate(
                                                    selectedDate,
                                                ).map((slot) => {
                                                    const topPx =
                                                        (slot.startMinutes /
                                                            60) *
                                                        60;
                                                    const heightPx = Math.max(
                                                        26,
                                                        (slot.durationMinutes /
                                                            60) *
                                                            60,
                                                    );

                                                    let statusStyle =
                                                        'border-emerald-500 bg-emerald-500/20 text-emerald-900 border-l-4';
                                                    let statusText =
                                                        t.available ||
                                                        'Available';
                                                    let icon = null;

                                                    if (
                                                        slot.status ===
                                                        'awaiting_payment'
                                                    ) {
                                                        statusStyle =
                                                            'border-amber-600 bg-amber-400 text-amber-950 border-l-4 font-bold shadow-sm';
                                                        statusText =
                                                            t.awaitingPayment ||
                                                            'Awaiting for payment';
                                                    } else if (
                                                        slot.status === 'booked'
                                                    ) {
                                                        statusStyle =
                                                            'border-indigo-700 bg-indigo-950 text-white border-l-4 font-bold shadow-sm';
                                                        statusText =
                                                            t.booked ||
                                                            'Booked';
                                                    } else if (
                                                        slot.status ===
                                                        'completed'
                                                    ) {
                                                        statusStyle =
                                                            'border-rose-800 bg-rose-600 text-white border-l-4 font-bold shadow-sm';
                                                        statusText =
                                                            t.completed ||
                                                            'Completed';
                                                        icon = (
                                                            <Check className="mr-1 inline h-3.5 w-3.5 text-white" />
                                                        );
                                                    } else if (
                                                        slot.status ===
                                                        'expired'
                                                    ) {
                                                        statusStyle =
                                                            'border-rose-400 bg-rose-500/15 text-rose-900 border-l-2';
                                                        statusText =
                                                            t.expired ||
                                                            'Expired';
                                                        icon = (
                                                            <Clock className="mr-1 inline h-3.5 w-3.5 text-rose-600" />
                                                        );
                                                    } else if (
                                                        slot.status ===
                                                        'group_session'
                                                    ) {
                                                        statusStyle =
                                                            'border-teal-700 bg-teal-600 text-white border-l-4 font-bold shadow-sm';
                                                        statusText = 'Group';
                                                        icon = (
                                                            <Users className="mr-1 inline h-3.5 w-3.5 text-white" />
                                                        );
                                                    }

                                                    return (
                                                        <div
                                                            key={slot.id}
                                                            onClick={(e) => {
                                                                e.stopPropagation();
                                                                setSelectedSlotDetail(
                                                                    slot,
                                                                );
                                                            }}
                                                            style={{
                                                                position:
                                                                    'absolute',
                                                                top: `${topPx}px`,
                                                                height: `${heightPx}px`,
                                                                left: '8px',
                                                                right: '8px',
                                                                zIndex: 10,
                                                            }}
                                                            title={`${slot.timeLabel} • ${statusText}`}
                                                            className={`availability-block flex cursor-pointer flex-col overflow-hidden rounded-xl p-2 transition-all hover:scale-[1.01] hover:shadow-md ${statusStyle}`}
                                                        >
                                                            <div className="flex items-center justify-between text-[11px] leading-tight">
                                                                <span className="flex items-center truncate font-bold">
                                                                    {icon}
                                                                    {
                                                                        slot.timeLabel
                                                                    }
                                                                </span>
                                                                <span className="ml-1 truncate text-[10px] font-extrabold tracking-wider uppercase opacity-90">
                                                                    {statusText}
                                                                </span>
                                                            </div>
                                                            {slot.appointment
                                                                ?.pupil && (
                                                                <div className="mt-0.5 truncate text-[11px] font-medium opacity-95">
                                                                    👤{' '}
                                                                    {
                                                                        slot
                                                                            .appointment
                                                                            .pupil
                                                                            .full_name
                                                                    }
                                                                </div>
                                                            )}
                                                            {slot.groupSession && (
                                                                <div className="mt-0.5 truncate text-[11px] font-medium opacity-95">
                                                                    👥 {slot.groupSession.title} ({slot.groupSession.occupied_seats ?? 0}/{slot.groupSession.max_seats})
                                                                </div>
                                                            )}
                                                        </div>
                                                    );
                                                })}

                                                {/* Red Current Time Indicator */}
                                                {formatDateString(
                                                    selectedDate,
                                                ) ===
                                                    formatDateString(
                                                        new Date(),
                                                    ) && (
                                                    <div
                                                        className="pointer-events-none absolute right-0 left-0 flex items-center border-t-2 border-red-500"
                                                        style={{
                                                            top: `${(nowTime.getHours() + nowTime.getMinutes() / 60) * 60}px`,
                                                        }}
                                                    >
                                                        <div className="-ml-1 h-2 w-2 rounded-full bg-red-500"></div>
                                                    </div>
                                                )}
                                            </div>
                                        ) : (
                                            getWeekDays(selectedDate).map(
                                                (day, colIdx) => (
                                                    <div
                                                        key={colIdx}
                                                        className="relative h-full min-w-[35px] flex-1 cursor-pointer border-r border-muted-foreground/10 transition-colors last:border-r-0 hover:bg-brand-brown/5 md:min-w-[100px]"
                                                        onClick={(e) =>
                                                            handleGridClick(
                                                                e,
                                                                day,
                                                            )
                                                        }
                                                    >
                                                        {/* Render 30-min Sub-slots with explicit status colors */}
                                                        {getSlotsWithStatusForDate(
                                                            day,
                                                        ).map((slot) => {
                                                            const topPx =
                                                                (slot.startMinutes /
                                                                    60) *
                                                                60;
                                                            const heightPx =
                                                                Math.max(
                                                                    22,
                                                                    (slot.durationMinutes /
                                                                        60) *
                                                                        60,
                                                                );

                                                            let statusStyle =
                                                                'border-emerald-500 bg-emerald-500/20 text-emerald-900 border-l-2';
                                                            let statusText =
                                                                t.available ||
                                                                'Available';
                                                            let icon = null;

                                                            if (
                                                                slot.status ===
                                                                'awaiting_payment'
                                                            ) {
                                                                statusStyle =
                                                                    'border-amber-600 bg-amber-400 text-amber-950 border-l-4 font-bold shadow-sm';
                                                                statusText =
                                                                    t.awaitingPayment ||
                                                                    'Awaiting for payment';
                                                            } else if (
                                                                slot.status ===
                                                                'booked'
                                                            ) {
                                                                statusStyle =
                                                                    'border-indigo-700 bg-indigo-950 text-white border-l-4 font-bold shadow-sm';
                                                                statusText =
                                                                    t.booked ||
                                                                    'Booked';
                                                            } else if (
                                                                slot.status ===
                                                                'completed'
                                                            ) {
                                                                statusStyle =
                                                                    'border-rose-800 bg-rose-600 text-white border-l-4 font-bold shadow-sm';
                                                                statusText =
                                                                    t.completed ||
                                                                    'Completed';
                                                                icon = (
                                                                    <Check className="mr-1 inline h-3 w-3 text-white" />
                                                                );
                                                            } else if (
                                                                slot.status ===
                                                                'expired'
                                                            ) {
                                                                statusStyle =
                                                                    'border-rose-400 bg-rose-500/15 text-rose-900 border-l-2';
                                                                statusText =
                                                                    t.expired ||
                                                                    'Expired';
                                                                icon = (
                                                                    <Clock className="mr-1 inline h-3 w-3 text-rose-600" />
                                                                );
                                                            } else if (
                                                                slot.status ===
                                                                'group_session'
                                                            ) {
                                                                statusStyle =
                                                                    'border-teal-700 bg-teal-600 text-white border-l-4 font-bold shadow-sm';
                                                                statusText = 'Group';
                                                                icon = (
                                                                    <Users className="mr-1 inline h-3 w-3 text-white" />
                                                                );
                                                            }

                                                            return (
                                                                <div
                                                                    key={
                                                                        slot.id
                                                                    }
                                                                    onClick={(
                                                                        e,
                                                                    ) => {
                                                                        e.stopPropagation();
                                                                        setSelectedSlotDetail(
                                                                            slot,
                                                                        );
                                                                    }}
                                                                    style={{
                                                                        position:
                                                                            'absolute',
                                                                        top: `${topPx}px`,
                                                                        height: `${heightPx}px`,
                                                                        left: '1px',
                                                                        right: '1px',
                                                                        zIndex: 10,
                                                                    }}
                                                                    title={`${slot.timeLabel} • ${statusText}`}
                                                                    className={`availability-block flex cursor-pointer flex-col overflow-hidden rounded-md p-1 transition-all hover:scale-[1.01] hover:shadow-md ${statusStyle}`}
                                                                >
                                                                    <div className="flex items-center justify-between text-[10px] leading-tight">
                                                                        <span className="flex items-center truncate font-semibold">
                                                                            {
                                                                                icon
                                                                            }
                                                                            <span className="hidden md:inline">
                                                                                {
                                                                                    slot.timeLabel
                                                                                }
                                                                            </span>
                                                                            <span className="inline md:hidden">
                                                                                {
                                                                                    slot.timeLabel.split(
                                                                                        ' - ',
                                                                                    )[0]
                                                                                }
                                                                            </span>
                                                                        </span>
                                                                        <span className="ml-1 hidden truncate text-[9px] font-extrabold tracking-wider uppercase opacity-90 md:inline">
                                                                            {
                                                                                statusText
                                                                            }
                                                                        </span>
                                                                    </div>
                                                                    {slot
                                                                        .appointment
                                                                        ?.pupil && (
                                                                        <div className="mt-0.5 hidden truncate text-[9px] font-medium opacity-95 md:block">
                                                                            👤{' '}
                                                                            {
                                                                                slot
                                                                                    .appointment
                                                                                    .pupil
                                                                                    .full_name
                                                                            }
                                                                        </div>
                                                                    )}
                                                                </div>
                                                            );
                                                        })}

                                                        {/* Red Current Time Indicator */}
                                                        {formatDateString(
                                                            day,
                                                        ) ===
                                                            formatDateString(
                                                                new Date(),
                                                            ) && (
                                                            <div
                                                                className="pointer-events-none absolute right-0 left-0 flex items-center border-t-2 border-red-500"
                                                                style={{
                                                                    top: `${(nowTime.getHours() + nowTime.getMinutes() / 60) * 60}px`,
                                                                }}
                                                            >
                                                                <div className="-ml-1.5 h-2.5 w-2.5 rounded-full bg-red-500"></div>
                                                            </div>
                                                        )}
                                                    </div>
                                                ),
                                            )
                                        )}
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
                </>
                )}
            </div>

            {/* Custom Google Calendar Event details / edit / delete modal */}
            {selectedEvent && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 backdrop-blur-sm">
                    <div className="relative flex w-full max-w-md animate-in flex-col rounded-2xl border bg-card p-6 shadow-2xl duration-150 zoom-in-95">
                        <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => {
                                setSelectedEvent(null);
                                setIsEditing(false);
                            }}
                            className="absolute top-4 right-4 h-8 w-8 rounded-lg"
                        >
                            <X className="h-4 w-4" />
                        </Button>

                        {isEditing ? (
                            <form onSubmit={handleUpdate} className="space-y-4">
                                <h3 className="text-lg font-bold text-foreground">
                                    {t.editAvailability}
                                </h3>

                                <div>
                                    <Label className="text-xs font-semibold">
                                        {t.availabilityType}
                                    </Label>
                                    <div className="mt-1 flex h-9 w-full items-center justify-between rounded-md border border-input bg-muted/40 px-3 py-1 text-sm font-medium text-foreground shadow-xs">
                                        <span>
                                            {editData.type === 'custom'
                                                ? t.singleDateOverride
                                                : t.weeklyRecurring}
                                        </span>
                                    </div>
                                </div>

                                {editData.type === 'recurring' ? (
                                    <div>
                                        <Label className="text-xs font-semibold">
                                            {t.dateDay}
                                        </Label>
                                        <Select
                                            value={editData.day_of_week}
                                            onValueChange={(val) =>
                                                setEditData((prev) => ({
                                                    ...prev,
                                                    day_of_week: val,
                                                }))
                                            }
                                        >
                                            <SelectTrigger className="mt-1 capitalize">
                                                <SelectValue />
                                            </SelectTrigger>
                                            <SelectContent>
                                                {[
                                                    'monday',
                                                    'tuesday',
                                                    'wednesday',
                                                    'thursday',
                                                    'friday',
                                                    'saturday',
                                                    'sunday',
                                                ].map((day) => (
                                                    <SelectItem
                                                        key={day}
                                                        value={day}
                                                        className="capitalize"
                                                    >
                                                        {daysMap[lang][
                                                            day as keyof (typeof daysMap)['en']
                                                        ] || day}
                                                    </SelectItem>
                                                ))}
                                            </SelectContent>
                                        </Select>
                                    </div>
                                ) : (
                                    <div>
                                        <Label className="text-xs font-semibold">
                                            {t.dateDay}
                                        </Label>
                                        <Input
                                            type="date"
                                            value={editData.date}
                                            onChange={(e) =>
                                                setEditData((prev) => ({
                                                    ...prev,
                                                    date: e.target.value,
                                                }))
                                            }
                                            className="mt-1"
                                        />
                                    </div>
                                )}

                                <div className="grid grid-cols-2 gap-3">
                                    <div>
                                        <Label className="text-xs font-semibold">
                                            {t.startTime}
                                        </Label>
                                        <Input
                                            type="time"
                                            value={editData.start_time}
                                            onChange={(e) =>
                                                setEditData((prev) => ({
                                                    ...prev,
                                                    start_time: e.target.value,
                                                }))
                                            }
                                            className="mt-1"
                                        />
                                    </div>
                                    <div>
                                        <Label className="text-xs font-semibold">
                                            {t.endTime}
                                        </Label>
                                        <Input
                                            type="time"
                                            value={editData.end_time}
                                            onChange={(e) =>
                                                setEditData((prev) => ({
                                                    ...prev,
                                                    end_time: e.target.value,
                                                }))
                                            }
                                            className="mt-1"
                                        />
                                    </div>
                                </div>

                                <div className="mt-6 flex justify-end gap-2 border-t pt-4">
                                    <Button
                                        type="button"
                                        variant="outline"
                                        onClick={() => setIsEditing(false)}
                                        className="rounded-lg"
                                    >
                                        {t.cancel}
                                    </Button>
                                    <Button
                                        type="submit"
                                        className="rounded-lg"
                                    >
                                        {t.updateAvailability}
                                    </Button>
                                </div>
                            </form>
                        ) : (
                            <>
                                <div className="mt-2 flex items-start gap-4">
                                    <div
                                        className={`flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl ${
                                            selectedEvent.type === 'custom'
                                                ? 'bg-emerald-500/10 text-emerald-600'
                                                : 'bg-brand-lightblue text-brand-brown'
                                        }`}
                                    >
                                        <Info className="h-5 w-5" />
                                    </div>
                                    <div className="flex-1">
                                        <h3 className="text-lg font-bold text-foreground capitalize">
                                            {selectedEvent.type === 'custom'
                                                ? t.typeSingleDate
                                                : t.typeWeeklyRecurring}
                                        </h3>

                                        <div className="mt-4 space-y-2 text-sm text-muted-foreground">
                                            <p className="flex items-center gap-2">
                                                <span className="font-semibold text-foreground">
                                                    {t.dateDay}
                                                </span>
                                                <span className="capitalize">
                                                    {selectedEvent.type ===
                                                    'recurring'
                                                        ? `${t.every} ${daysMap[lang][selectedEvent.day_of_week as keyof (typeof daysMap)['en']] || selectedEvent.day_of_week}`
                                                        : parseUtcDate(
                                                              selectedEvent.start_at,
                                                          ).toLocaleDateString(
                                                              localeMap[lang],
                                                              {
                                                                  weekday:
                                                                      'long',
                                                                  month: 'long',
                                                                  day: 'numeric',
                                                                  year: 'numeric',
                                                              },
                                                          )}
                                                </span>
                                            </p>
                                            <p className="flex items-center gap-2">
                                                <span className="font-semibold text-foreground">
                                                    {t.timeRange}
                                                </span>
                                                <span>
                                                    {getEventTimeLabel(
                                                        selectedEvent,
                                                    )}
                                                </span>
                                            </p>
                                            <p className="flex items-center gap-2">
                                                <span className="font-semibold text-foreground">
                                                    {t.slotDurationLabel}
                                                </span>
                                                <span>
                                                    {selectedEvent.slot_duration ===
                                                    0
                                                        ? t.slotDurationAll
                                                        : `${selectedEvent.slot_duration} ${t.minutesPerSession}`}
                                                </span>
                                            </p>
                                        </div>
                                    </div>
                                </div>

                                <div className="mt-4 border-t pt-4">
                                    <h4 className="text-xs font-bold text-foreground">
                                        {t.deleteRangeTitle}
                                    </h4>
                                    <p className="mt-0.5 mb-2 text-[10px] text-muted-foreground">
                                        {t.deleteRangeDesc}
                                    </p>
                                    <div className="grid grid-cols-2 gap-2">
                                        <div>
                                            <Label className="text-[10px]">
                                                {t.startTime}
                                            </Label>
                                            <Input
                                                type="time"
                                                value={rangeStartVal}
                                                onChange={(e) =>
                                                    setRangeStartVal(
                                                        e.target.value,
                                                    )
                                                }
                                                className="h-8 px-2 text-xs"
                                            />
                                        </div>
                                        <div>
                                            <Label className="text-[10px]">
                                                {t.endTime}
                                            </Label>
                                            <Input
                                                type="time"
                                                value={rangeEndVal}
                                                onChange={(e) =>
                                                    setRangeEndVal(
                                                        e.target.value,
                                                    )
                                                }
                                                className="h-8 px-2 text-xs"
                                            />
                                        </div>
                                    </div>
                                    <Button
                                        type="button"
                                        variant="outline"
                                        onClick={handleDeleteRange}
                                        className="mt-2.5 flex h-8 w-full items-center justify-center gap-1.5 rounded-lg border-red-200 text-xs font-medium text-red-600 hover:bg-red-50 hover:text-red-700"
                                    >
                                        <Trash2 className="h-3.5 w-3.5" />
                                        {t.deleteRangeButton}
                                    </Button>
                                </div>

                                <div className="mt-6 flex flex-wrap justify-end gap-2 border-t pt-4">
                                    <Button
                                        variant="outline"
                                        onClick={() => setIsEditing(true)}
                                        className="rounded-lg"
                                    >
                                        {t.editAvailability}
                                    </Button>
                                    <Button
                                        variant="destructive"
                                        onClick={() =>
                                            handleDelete(selectedEvent.id)
                                        }
                                        className="flex items-center gap-2 rounded-lg"
                                    >
                                        <Trash2 className="h-4 w-4" />{' '}
                                        {t.deleteAvailability}
                                    </Button>
                                </div>
                            </>
                        )}
                    </div>
                </div>
            )}

            {/* Mobile Floating Action Button (FAB) */}
            <button
                type="button"
                onClick={handleOpenCreateModal}
                className="fixed bottom-6 right-6 z-40 flex h-14 w-14 items-center justify-center rounded-full bg-brand-brown text-white shadow-2xl transition-transform hover:scale-105 active:scale-95 md:hidden dark:bg-brand-yellow dark:text-[#061445]"
                aria-label={t.createAvailability}
                title={t.createAvailability}
            >
                <Plus className="h-7 w-7" />
            </button>

            {/* Unified Create Modal (Option C: 1-on-1 Availability OR Group Session) */}
            {isCreateModalOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm">
                    <div className="relative flex w-full max-w-lg animate-in flex-col rounded-2xl border bg-card p-6 shadow-2xl duration-150 zoom-in-95 max-h-[90vh] overflow-y-auto">
                        <Button
                            variant="ghost"
                            size="icon"
                            type="button"
                            onClick={() => setIsCreateModalOpen(false)}
                            className="absolute top-4 right-4 h-8 w-8 rounded-lg"
                        >
                            <X className="h-4 w-4" />
                        </Button>

                        {/* Mode Switcher: 1-on-1 Open Window vs Group Session */}
                        <div className="mb-4 grid grid-cols-2 gap-1.5 rounded-xl bg-muted/60 p-1 border pr-8">
                            <button
                                type="button"
                                onClick={() => setCreateModalKind('one_on_one')}
                                className={`flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold transition-all ${
                                    createModalKind === 'one_on_one'
                                        ? 'bg-background text-foreground shadow-xs'
                                        : 'text-muted-foreground hover:text-foreground'
                                }`}
                            >
                                <Clock className="h-3.5 w-3.5" />
                                <span>1-on-1 Availability</span>
                            </button>
                            <button
                                type="button"
                                onClick={() => setCreateModalKind('group')}
                                className={`flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold transition-all ${
                                    createModalKind === 'group'
                                        ? 'bg-teal-600 text-white shadow-xs'
                                        : 'text-muted-foreground hover:text-foreground'
                                }`}
                            >
                                <Users className="h-3.5 w-3.5" />
                                <span>Group Session</span>
                            </button>
                        </div>

                        {createModalKind === 'group' ? (
                            <form
                                onSubmit={handleCreateCalendarGroupSession}
                                noValidate
                                className="space-y-4"
                            >
                                <div>
                                    <h3 className="text-lg font-bold text-foreground">
                                        Schedule Group Session
                                    </h3>
                                    <p className="text-xs text-muted-foreground mt-0.5">
                                        Overrides free 1-on-1 slots in this window automatically (cannot overlap booked/pending 1-on-1 lessons). Free slots restore automatically if cancelled.
                                    </p>
                                </div>

                                <div className="grid gap-1.5">
                                    <Label htmlFor="cal_gs_title" className="text-xs font-semibold">
                                        Title
                                    </Label>
                                    <Input
                                        id="cal_gs_title"
                                        required
                                        value={calGroupTitle}
                                        onChange={(e) => setCalGroupTitle(e.target.value)}
                                        placeholder="IELTS Speaking Part 2 & 3 Debates"
                                    />
                                </div>

                                <div className="grid gap-1.5">
                                    <Label htmlFor="cal_gs_topic" className="text-xs font-semibold">
                                        Topic / Description (optional)
                                    </Label>
                                    <Input
                                        id="cal_gs_topic"
                                        value={calGroupTopic}
                                        onChange={(e) => setCalGroupTopic(e.target.value)}
                                        placeholder="Guided fluency & vocabulary feedback"
                                    />
                                </div>

                                <div className="grid gap-1.5">
                                    <Label className="text-xs font-semibold">Target Level</Label>
                                    <div className="flex flex-wrap gap-1.5">
                                        {['All Levels', 'A1-A2', 'B1-B2', 'C1-C2', 'IELTS Prep', 'Custom'].map((lvl) => (
                                            <Button
                                                key={lvl}
                                                type="button"
                                                size="sm"
                                                variant={calGroupLevel === lvl ? 'default' : 'outline'}
                                                onClick={() => setCalGroupLevel(lvl)}
                                                className="h-7 rounded-lg px-2.5 text-xs"
                                            >
                                                {lvl}
                                            </Button>
                                        ))}
                                    </div>
                                    {calGroupLevel === 'Custom' && (
                                        <Input
                                            value={calGroupCustomLevel}
                                            onChange={(e) => setCalGroupCustomLevel(e.target.value)}
                                            placeholder="e.g. Band 7–8"
                                        />
                                    )}
                                </div>

                                <div className="grid gap-1.5">
                                    <div className="flex items-center justify-between">
                                        <Label htmlFor="cal_gs_start" className="text-xs font-semibold">
                                            Start Date & Time
                                        </Label>
                                        <span className="text-[11px] font-medium text-muted-foreground">
                                            Asia/Tashkent (UTC+5)
                                        </span>
                                    </div>
                                    <Input
                                        id="cal_gs_start"
                                        type="datetime-local"
                                        required
                                        value={calGroupStartAt}
                                        onChange={(e) => setCalGroupStartAt(e.target.value)}
                                    />
                                </div>

                                <div className="grid grid-cols-2 gap-3">
                                    <div className="grid gap-1.5">
                                        <Label className="text-xs font-semibold">Duration (min)</Label>
                                        <div className="flex flex-wrap gap-1">
                                            {['30', '45', '60', '90'].map((d) => (
                                                <Button
                                                    key={d}
                                                    type="button"
                                                    size="sm"
                                                    variant={calGroupDuration === d ? 'default' : 'outline'}
                                                    onClick={() => setCalGroupDuration(d)}
                                                    className="h-7 rounded-lg px-2 text-xs tabular-nums"
                                                >
                                                    {d}m
                                                </Button>
                                            ))}
                                        </div>
                                        <Input
                                            type="number"
                                            min={30}
                                            max={180}
                                            value={calGroupDuration}
                                            onChange={(e) => setCalGroupDuration(e.target.value)}
                                            className="h-8 text-xs tabular-nums"
                                        />
                                    </div>
                                    <div className="grid gap-1.5">
                                        <Label className="text-xs font-semibold">Max Seats (2–20)</Label>
                                        <div className="flex flex-wrap gap-1">
                                            {['3', '5', '8', '10'].map((s) => (
                                                <Button
                                                    key={s}
                                                    type="button"
                                                    size="sm"
                                                    variant={calGroupSeats === s ? 'default' : 'outline'}
                                                    onClick={() => setCalGroupSeats(s)}
                                                    className="h-7 rounded-lg px-2 text-xs tabular-nums"
                                                >
                                                    {s}
                                                </Button>
                                            ))}
                                        </div>
                                        <Input
                                            type="number"
                                            min={2}
                                            max={20}
                                            value={calGroupSeats}
                                            onChange={(e) => setCalGroupSeats(e.target.value)}
                                            className="h-8 text-xs tabular-nums"
                                        />
                                    </div>
                                </div>

                                <div className="grid gap-1.5">
                                    <Label htmlFor="cal_gs_price" className="text-xs font-semibold">
                                        Price / Seat (UZS)
                                    </Label>
                                    <div className="flex flex-wrap gap-1.5">
                                        {['30000', '50000', '75000', '100000'].map((p) => (
                                            <Button
                                                key={p}
                                                type="button"
                                                size="sm"
                                                variant={calGroupPrice.replace(/\D/g, '') === p ? 'default' : 'outline'}
                                                onClick={() => setCalGroupPrice(p)}
                                                className="h-7 rounded-lg px-2 text-xs tabular-nums"
                                            >
                                                {Number(p).toLocaleString('ru-RU').replace(/,/g, ' ')}
                                            </Button>
                                        ))}
                                    </div>
                                    <Input
                                        id="cal_gs_price"
                                        value={calGroupPrice}
                                        onChange={(e) => setCalGroupPrice(e.target.value.replace(/\D/g, ''))}
                                        className="tabular-nums"
                                    />
                                </div>

                                {calGroupError && (
                                    <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/30 dark:text-rose-300">
                                        {calGroupError}
                                    </div>
                                )}

                                <div className="mt-4 flex justify-end gap-3 border-t pt-4">
                                    <Button
                                        type="button"
                                        variant="outline"
                                        onClick={() => setIsCreateModalOpen(false)}
                                        className="rounded-xl"
                                    >
                                        {t.cancel}
                                    </Button>
                                    <Button
                                        type="submit"
                                        disabled={calGroupSubmitting}
                                        className="rounded-xl bg-teal-600 font-semibold text-white hover:bg-teal-700"
                                    >
                                        {calGroupSubmitting && (
                                            <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                                        )}
                                        Create Group Session
                                    </Button>
                                </div>
                            </form>
                        ) : (
                        <form onSubmit={submit} className="space-y-4">
                            <div>
                                <h3 className="text-lg font-bold text-foreground">
                                    {t.addAvailability}
                                </h3>
                                <p className="text-xs text-muted-foreground mt-0.5">
                                    {data.type === 'recurring'
                                        ? t.recurringSchedule
                                        : t.specificDates}
                                </p>
                            </div>

                        <div className="space-y-4">
                            {/* Main Mode Toggle: Weekly Recurring vs Specific Dates */}
                            <div>
                                <Label className="text-xs font-semibold">
                                    {t.availabilityType}
                                </Label>
                                <div className="mt-1.5 grid grid-cols-2 gap-2">
                                    <button
                                        type="button"
                                        onClick={() =>
                                            setData('type', 'recurring')
                                        }
                                        className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-semibold transition-all ${
                                            data.type === 'recurring'
                                                ? 'border-brand-brown bg-brand-brown text-white shadow-sm'
                                                : 'border-border bg-card text-foreground hover:bg-muted'
                                        }`}
                                    >
                                        <Repeat className="h-4 w-4" />
                                        {t.weeklyRecurring}
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() =>
                                            setData('type', 'custom')
                                        }
                                        className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-semibold transition-all ${
                                            data.type === 'custom'
                                                ? 'border-brand-brown bg-brand-brown text-white shadow-sm'
                                                : 'border-border bg-card text-foreground hover:bg-muted'
                                        }`}
                                    >
                                        <CalendarIcon className="h-4 w-4" />
                                        {t.singleDate}
                                    </button>
                                </div>
                            </div>

                            {/* Section when Recurring */}
                            {data.type === 'recurring' && (
                                <div className="space-y-2.5 rounded-2xl border border-muted bg-muted/20 p-3">
                                    <div className="flex items-center justify-between">
                                        <Label className="text-xs font-semibold">
                                            {t.selectDays}
                                        </Label>
                                        <span className="text-[11px] text-muted-foreground">
                                            {data.days_of_week?.length || 0} / 7
                                        </span>
                                    </div>

                                    {/* Presets: All 7 Days, Weekdays, Weekends */}
                                    <div className="flex flex-wrap items-center gap-1.5">
                                        <button
                                            type="button"
                                            onClick={() =>
                                                setData('days_of_week', [
                                                    ...ALL_DAYS,
                                                ])
                                            }
                                            className={`rounded-lg border px-2.5 py-1 text-xs transition-colors ${
                                                data.days_of_week?.length === 7
                                                    ? 'border-brand-brown bg-brand-brown font-semibold text-white shadow-sm'
                                                    : 'border-border bg-card text-muted-foreground hover:bg-muted hover:text-foreground'
                                            }`}
                                        >
                                            {t.allDays}
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() =>
                                                setData('days_of_week', [
                                                    ...WEEKDAYS,
                                                ])
                                            }
                                            className={`rounded-lg border px-2.5 py-1 text-xs transition-colors ${
                                                data.days_of_week?.length ===
                                                    5 &&
                                                WEEKDAYS.every((d) =>
                                                    data.days_of_week?.includes(
                                                        d,
                                                    ),
                                                )
                                                    ? 'border-brand-brown bg-brand-brown font-semibold text-white shadow-sm'
                                                    : 'border-border bg-card text-muted-foreground hover:bg-muted hover:text-foreground'
                                            }`}
                                        >
                                            {t.weekdays}
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() =>
                                                setData('days_of_week', [
                                                    ...WEEKENDS,
                                                ])
                                            }
                                            className={`rounded-lg border px-2.5 py-1 text-xs transition-colors ${
                                                data.days_of_week?.length ===
                                                    2 &&
                                                WEEKENDS.every((d) =>
                                                    data.days_of_week?.includes(
                                                        d,
                                                    ),
                                                )
                                                    ? 'border-brand-brown bg-brand-brown font-semibold text-white shadow-sm'
                                                    : 'border-border bg-card text-muted-foreground hover:bg-muted hover:text-foreground'
                                            }`}
                                        >
                                            {t.weekends}
                                        </button>
                                    </div>

                                    {/* 7 Day Pills */}
                                    <div className="grid grid-cols-7 gap-1.5 pt-1">
                                        {ALL_DAYS.map((dayKey, idx) => {
                                            const isSelected =
                                                data.days_of_week?.includes(
                                                    dayKey,
                                                );
                                            return (
                                                <button
                                                    key={dayKey}
                                                    type="button"
                                                    onClick={() => {
                                                        const current =
                                                            data.days_of_week ||
                                                            [];
                                                        if (isSelected) {
                                                            setData(
                                                                'days_of_week',
                                                                current.filter(
                                                                    (
                                                                        d: string,
                                                                    ) =>
                                                                        d !==
                                                                        dayKey,
                                                                ),
                                                            );
                                                        } else {
                                                            setData(
                                                                'days_of_week',
                                                                [
                                                                    ...current,
                                                                    dayKey,
                                                                ],
                                                            );
                                                        }
                                                    }}
                                                    className={`flex flex-col items-center justify-center rounded-xl border py-2 px-1 text-xs transition-all ${
                                                        isSelected
                                                            ? 'border-brand-brown bg-brand-brown font-bold text-white shadow-sm ring-2 ring-brand-brown/20'
                                                            : 'border-border bg-card font-medium text-foreground hover:bg-muted'
                                                    }`}
                                                >
                                                    <span className="text-[11px] font-semibold uppercase tracking-wider">
                                                        {t.weeksShort[idx]}
                                                    </span>
                                                    {isSelected && (
                                                        <Check className="mt-0.5 h-3 w-3" />
                                                    )}
                                                </button>
                                            );
                                        })}
                                    </div>
                                    {(!data.days_of_week ||
                                        data.days_of_week.length === 0) && (
                                        <p className="text-xs text-destructive">
                                            {t.selectAtLeastOneDay}
                                        </p>
                                    )}
                                    {errors.days_of_week && (
                                        <p className="text-xs text-destructive">
                                            {errors.days_of_week}
                                        </p>
                                    )}
                                    {errors.day_of_week && (
                                        <p className="text-xs text-destructive">
                                            {errors.day_of_week}
                                        </p>
                                    )}
                                </div>
                            )}

                            {/* Section when Custom Dates */}
                            {data.type === 'custom' && (
                                <div className="space-y-3 rounded-2xl border border-muted bg-muted/20 p-3">
                                    {/* Sub-selector: Single Date vs Date Range */}
                                    <div className="flex rounded-lg border border-border bg-card p-0.5">
                                        <button
                                            type="button"
                                            onClick={() =>
                                                setData('custom_mode', 'single')
                                            }
                                            className={`flex-1 rounded-md py-1.5 text-xs font-semibold transition-all ${
                                                data.custom_mode !== 'range'
                                                    ? 'bg-brand-brown text-white shadow-sm'
                                                    : 'text-muted-foreground hover:text-foreground'
                                            }`}
                                        >
                                            {t.singleDate}
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() =>
                                                setData('custom_mode', 'range')
                                            }
                                            className={`flex-1 rounded-md py-1.5 text-xs font-semibold transition-all ${
                                                data.custom_mode === 'range'
                                                    ? 'bg-brand-brown text-white shadow-sm'
                                                    : 'text-muted-foreground hover:text-foreground'
                                            }`}
                                        >
                                            {t.dateRange}
                                        </button>
                                    </div>

                                    {data.custom_mode === 'range' ? (
                                        <div className="grid grid-cols-2 gap-3">
                                            <div className="grid gap-1.5">
                                                <Label
                                                    htmlFor="start_date"
                                                    className="text-xs font-semibold"
                                                >
                                                    {t.startDate}
                                                </Label>
                                                <Input
                                                    id="start_date"
                                                    type="date"
                                                    value={data.start_date}
                                                    min={formatDateString(
                                                        nowTime,
                                                    )}
                                                    onChange={(e) =>
                                                        setData(
                                                            'start_date',
                                                            e.target.value,
                                                        )
                                                    }
                                                    className="rounded-xl"
                                                    required
                                                />
                                                {errors.start_date && (
                                                    <p className="text-xs text-destructive">
                                                        {errors.start_date}
                                                    </p>
                                                )}
                                            </div>
                                            <div className="grid gap-1.5">
                                                <Label
                                                    htmlFor="end_date"
                                                    className="text-xs font-semibold"
                                                >
                                                    {t.endDate}
                                                </Label>
                                                <Input
                                                    id="end_date"
                                                    type="date"
                                                    value={data.end_date}
                                                    min={
                                                        data.start_date ||
                                                        formatDateString(nowTime)
                                                    }
                                                    onChange={(e) =>
                                                        setData(
                                                            'end_date',
                                                            e.target.value,
                                                        )
                                                    }
                                                    className="rounded-xl"
                                                    required
                                                />
                                                {errors.end_date && (
                                                    <p className="text-xs text-destructive">
                                                        {errors.end_date}
                                                    </p>
                                                )}
                                            </div>
                                        </div>
                                    ) : (
                                        <div className="grid gap-1.5">
                                            <Label
                                                htmlFor="single_date"
                                                className="text-xs font-semibold"
                                            >
                                                {t.date}
                                            </Label>
                                            <Input
                                                id="single_date"
                                                type="date"
                                                value={data.date}
                                                min={formatDateString(nowTime)}
                                                onChange={(e) =>
                                                    setData(
                                                        'date',
                                                        e.target.value,
                                                    )
                                                }
                                                className="rounded-xl"
                                                required
                                            />
                                            {errors.start_date && (
                                                <p className="text-xs text-destructive">
                                                    {errors.start_date}
                                                </p>
                                            )}
                                        </div>
                                    )}
                                </div>
                            )}

                            {/* Time Range */}
                            <div className="grid grid-cols-2 gap-4">
                                <div className="grid gap-1.5">
                                    <Label
                                        htmlFor="start_time"
                                        className="text-xs font-semibold"
                                    >
                                        {t.startTime}
                                    </Label>
                                    <Input
                                        id="start_time"
                                        type="time"
                                        value={data.start_time}
                                        onChange={(e) =>
                                            setData(
                                                'start_time',
                                                e.target.value,
                                            )
                                        }
                                        className="rounded-xl"
                                        required
                                    />
                                    {errors.start_time && (
                                        <p className="text-xs text-destructive">
                                            {errors.start_time}
                                        </p>
                                    )}
                                </div>
                                <div className="grid gap-1.5">
                                    <Label
                                        htmlFor="end_time"
                                        className="text-xs font-semibold"
                                    >
                                        {t.endTime}
                                    </Label>
                                    <Input
                                        id="end_time"
                                        type="time"
                                        value={data.end_time}
                                        onChange={(e) =>
                                            setData('end_time', e.target.value)
                                        }
                                        className="rounded-xl"
                                        required
                                    />
                                    {errors.end_time && (
                                        <p className="text-xs text-destructive">
                                            {errors.end_time}
                                        </p>
                                    )}
                                </div>
                            </div>

                            {/* Dynamic Past-Time Filter Notice */}
                            {(() => {
                                const notice = getPastTimeNotice();
                                if (!notice) return null;
                                return (
                                    <div
                                        className={`flex items-start gap-2.5 rounded-xl border p-3 text-xs leading-relaxed ${
                                            notice.type === 'passed'
                                                ? 'border-amber-200 bg-amber-50/80 text-amber-900 dark:border-amber-900/40 dark:bg-amber-950/40 dark:text-amber-200'
                                                : 'border-blue-200 bg-blue-50/80 text-blue-900 dark:border-blue-900/40 dark:bg-blue-950/40 dark:text-blue-200'
                                        }`}
                                    >
                                        {notice.type === 'passed' ? (
                                            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                                        ) : (
                                            <Info className="mt-0.5 h-4 w-4 shrink-0 text-blue-600 dark:text-blue-400" />
                                        )}
                                        <div>{notice.message}</div>
                                    </div>
                                );
                            })()}
                        </div>

                        {/* Modal Actions */}
                        <div className="mt-6 flex justify-end gap-3 border-t pt-4">
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => setIsCreateModalOpen(false)}
                                className="rounded-xl"
                            >
                                {t.cancel}
                            </Button>
                            <Button
                                type="submit"
                                disabled={
                                    processing ||
                                    (data.type === 'recurring' &&
                                        (!data.days_of_week ||
                                            data.days_of_week.length === 0))
                                }
                                className="rounded-xl bg-brand-button font-semibold text-brand-brown shadow-sm hover:bg-brand-button-hover dark:bg-brand-yellow dark:text-[#061445]"
                            >
                                {processing ? t.saving : t.save}
                            </Button>
                        </div>
                    </form>
                    )}
                    </div>
                </div>
            )}

            {/* Selected Slot Detail Modal */}
            {selectedSlotDetail && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm">
                    <div className="w-full max-w-md animate-in rounded-2xl border border-gray-100 bg-white p-6 shadow-xl duration-150 zoom-in-95 fade-in dark:border-white/10 dark:bg-card dark:text-white">
                        <div className="mb-4 flex items-center justify-between border-b pb-3 dark:border-white/10">
                            <div className="flex items-center gap-2">
                                <CalendarIcon className="h-5 w-5 text-[#1E2A5A] dark:text-brand-yellow" />
                                <h3 className="text-base font-bold text-[#1E2A5A] dark:text-white">
                                    Session Details
                                </h3>
                            </div>
                            <button
                                onClick={() => setSelectedSlotDetail(null)}
                                className="rounded-full p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-600 dark:hover:bg-white/10 dark:hover:text-white"
                            >
                                <X className="h-5 w-5" />
                            </button>
                        </div>

                        <div className="space-y-3 text-sm text-gray-700 dark:text-gray-300">
                            <div className="flex items-center justify-between rounded-xl border bg-gray-50 p-2.5 dark:border-white/10 dark:bg-white/5">
                                <span className="font-medium text-gray-500 dark:text-muted-foreground">
                                    Time Range:
                                </span>
                                <span className="font-bold text-gray-900 dark:text-white">
                                    {selectedSlotDetail.timeLabel}
                                </span>
                            </div>

                            <div className="flex items-center justify-between rounded-xl border bg-gray-50 p-2.5 dark:border-white/10 dark:bg-white/5">
                                <span className="font-medium text-gray-500 dark:text-muted-foreground">
                                    Status:
                                </span>
                                <span
                                    className={`rounded-full px-2.5 py-0.5 text-xs font-extrabold tracking-wider uppercase ${
                                        selectedSlotDetail.status ===
                                        'group_session'
                                            ? 'border border-teal-600 bg-teal-600 text-white'
                                            : selectedSlotDetail.status ===
                                                'awaiting_payment'
                                              ? 'border border-amber-300 bg-amber-100 text-amber-900 dark:border-amber-500/30 dark:bg-amber-950/40 dark:text-amber-300'
                                              : selectedSlotDetail.status ===
                                                  'booked'
                                                ? 'border border-indigo-700 bg-indigo-950 text-white dark:border-indigo-500/30 dark:bg-indigo-950/60 dark:text-indigo-200'
                                                : selectedSlotDetail.status ===
                                                    'completed'
                                                  ? 'border border-rose-300 bg-rose-100 text-rose-900 dark:border-rose-500/30 dark:bg-rose-950/40 dark:text-rose-300'
                                                  : selectedSlotDetail.status ===
                                                      'expired'
                                                    ? 'border border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-500/30 dark:bg-rose-950/30 dark:text-rose-300'
                                                    : 'border border-emerald-300 bg-emerald-100 text-emerald-900 dark:border-emerald-500/30 dark:bg-emerald-950/40 dark:text-emerald-300'
                                    }`}
                                >
                                    {selectedSlotDetail.status ===
                                    'group_session'
                                        ? 'Group Session (Overrides 1-on-1)'
                                        : selectedSlotDetail.status ===
                                            'awaiting_payment'
                                          ? 'Awaiting for payment'
                                          : selectedSlotDetail.status === 'booked'
                                            ? 'Booked'
                                            : selectedSlotDetail.status ===
                                                'completed'
                                              ? 'Completed'
                                              : selectedSlotDetail.status ===
                                                  'expired'
                                                ? 'Expired'
                                                : 'Available'}
                                </span>
                            </div>

                            {selectedSlotDetail.groupSession && (
                                <div className="space-y-2 rounded-xl border border-teal-200 bg-teal-50/70 p-3 text-xs dark:border-teal-800 dark:bg-teal-950/30">
                                    <div className="flex items-center justify-between font-bold text-teal-900 dark:text-teal-200">
                                        <span>{selectedSlotDetail.groupSession.title}</span>
                                        <span className="tabular-nums">
                                            {selectedSlotDetail.groupSession.occupied_seats ?? 0}/{selectedSlotDetail.groupSession.max_seats} seats
                                        </span>
                                    </div>
                                    <p className="text-teal-800/80 dark:text-teal-300/80">
                                        This slot is locked by a group session. Free 1-on-1 availability underneath restores automatically if cancelled.
                                    </p>
                                </div>
                            )}

                            {selectedSlotDetail.appointment?.pupil && (
                                <div className="flex items-center justify-between rounded-xl border bg-gray-50 p-2.5 dark:border-white/10 dark:bg-white/5">
                                    <span className="font-medium text-gray-500 dark:text-muted-foreground">
                                        Student:
                                    </span>
                                    <span className="flex items-center gap-1.5 font-bold text-gray-900 dark:text-white">
                                        <User className="h-4 w-4 text-brand-brown dark:text-brand-yellow" />
                                        {
                                            selectedSlotDetail.appointment.pupil
                                                .full_name
                                        }
                                    </span>
                                </div>
                            )}

                            {selectedSlotDetail.appointment?.topics &&
                                selectedSlotDetail.appointment.topics.length >
                                    0 && (
                                    <div className="flex items-center justify-between rounded-xl border bg-gray-50 p-2.5 dark:border-white/10 dark:bg-white/5">
                                        <span className="font-medium text-gray-500 dark:text-muted-foreground">
                                            Topics:
                                        </span>
                                        <span className="font-bold text-gray-900 dark:text-white">
                                            {selectedSlotDetail.appointment.topics.join(
                                                ', ',
                                            )}
                                        </span>
                                    </div>
                                )}

                            {selectedSlotDetail.status === 'expired' && (
                                <div className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50/80 p-3 text-xs text-rose-800">
                                    <Clock className="mt-0.5 h-4 w-4 shrink-0 text-rose-500" />
                                    <span>{t.bookingExpiredNotice}</span>
                                </div>
                            )}
                        </div>

                        <div className="mt-6 flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between border-t pt-4 dark:border-gray-800">
                            {selectedSlotDetail.groupSession && (
                                <Button
                                    type="button"
                                    size="sm"
                                    onClick={() => {
                                        setSelectedSlotDetail(null);
                                        setMainTab('groups');
                                    }}
                                    className="rounded-xl bg-teal-600 text-xs font-semibold text-white hover:bg-teal-700"
                                >
                                    Manage Group Session
                                </Button>
                            )}
                            {!selectedSlotDetail.appointment &&
                                !selectedSlotDetail.groupSession &&
                                selectedSlotDetail.avail && (
                                    <div className="flex flex-wrap items-center gap-2">
                                        <Button
                                            type="button"
                                            variant="destructive"
                                            size="sm"
                                            onClick={() =>
                                                handleOpenDeleteSlot(
                                                    selectedSlotDetail,
                                                )
                                            }
                                            className="flex items-center gap-1.5 rounded-xl text-xs font-semibold shadow-xs"
                                        >
                                            <Trash2 className="h-3.5 w-3.5" />
                                            {t.removeThisSlot}
                                        </Button>
                                        <Button
                                            type="button"
                                            variant="outline"
                                            size="sm"
                                            onClick={() => {
                                                const avail =
                                                    selectedSlotDetail.avail;
                                                setSelectedSlotDetail(null);
                                                setSelectedEvent(avail);
                                            }}
                                            className="rounded-xl text-xs font-semibold text-gray-600 hover:text-gray-900 dark:text-gray-400 dark:hover:text-white"
                                        >
                                            {t.editBlock}
                                        </Button>
                                    </div>
                                )}
                            <Button
                                variant="outline"
                                onClick={() => setSelectedSlotDetail(null)}
                                className="rounded-xl font-semibold sm:ml-auto"
                            >
                                {t.cancel}
                            </Button>
                        </div>
                    </div>
                </div>
            )}

            {/* In-App Confirmation Modal (Option C & Accidental Deletion Prevention) */}
            {deleteTarget && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
                    <div className="w-full max-w-lg animate-in rounded-2xl border border-gray-100 bg-white p-6 shadow-2xl duration-150 zoom-in-95 fade-in dark:border-white/10 dark:bg-card dark:text-white">
                        {/* Header */}
                        <div className="mb-4 flex items-start justify-between border-b pb-4 dark:border-white/10">
                            <div className="flex items-center gap-3">
                                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-rose-100 text-rose-600 dark:bg-rose-950/60 dark:text-rose-400">
                                    <Trash2 className="h-6 w-6" />
                                </div>
                                <div>
                                    <h3 className="text-lg font-bold text-gray-900 dark:text-white">
                                        {deleteTarget.type === 'slot'
                                            ? t.removeSlot
                                            : deleteTarget.type === 'range'
                                              ? t.deleteRangeTitle
                                              : deleteTarget.type === 'block'
                                                ? t.deleteAvailability
                                                : deleteTarget.type ===
                                                    'clear_day'
                                                  ? t.clearDay
                                                  : t.clearDays}
                                    </h3>
                                    <p className="text-xs text-gray-500 dark:text-gray-400">
                                        {deleteTarget.type === 'slot'
                                            ? t.confirmRemoveSlot
                                            : deleteTarget.type === 'range'
                                              ? t.confirmDeleteRange
                                              : deleteTarget.type === 'block'
                                                ? t.confirmDelete
                                                : deleteTarget.type ===
                                                    'clear_day'
                                                  ? t.clearDayConfirm
                                                  : t.clearDaysConfirm}
                                    </p>
                                </div>
                            </div>
                            <button
                                onClick={() =>
                                    !isDeleting && setDeleteTarget(null)
                                }
                                disabled={isDeleting}
                                className="rounded-full p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-600 dark:hover:bg-white/10 dark:hover:text-white"
                            >
                                <X className="h-5 w-5" />
                            </button>
                        </div>

                        {/* Target Summary Box */}
                        <div className="mb-5 space-y-2.5 rounded-2xl border border-gray-100 bg-gray-50/80 p-3.5 text-sm dark:border-white/10 dark:bg-white/5">
                            {deleteTarget.type === 'slot' && (
                                <>
                                    <div className="flex items-center justify-between">
                                        <span className="font-medium text-gray-500 dark:text-gray-400">
                                            {t.date}:
                                        </span>
                                        <span className="font-semibold text-gray-900 dark:text-white">
                                            {deleteTarget.dateStr}
                                        </span>
                                    </div>
                                    <div className="flex items-center justify-between">
                                        <span className="font-medium text-gray-500 dark:text-gray-400">
                                            {t.timeRange}:
                                        </span>
                                        <span className="font-bold text-gray-900 dark:text-white">
                                            {deleteTarget.timeLabel}
                                        </span>
                                    </div>
                                </>
                            )}

                            {deleteTarget.type === 'range' && (
                                <>
                                    <div className="flex items-center justify-between">
                                        <span className="font-medium text-gray-500 dark:text-gray-400">
                                            {t.date}:
                                        </span>
                                        <span className="font-semibold text-gray-900 dark:text-white">
                                            {deleteTarget.dateStr}
                                        </span>
                                    </div>
                                    <div className="flex items-center justify-between">
                                        <span className="font-medium text-gray-500 dark:text-gray-400">
                                            {t.timeRange}:
                                        </span>
                                        <span className="font-bold text-gray-900 dark:text-white">
                                            {deleteTarget.rangeStart} -{' '}
                                            {deleteTarget.rangeEnd}
                                        </span>
                                    </div>
                                </>
                            )}

                            {deleteTarget.type === 'block' && (
                                <>
                                    <div className="flex items-center justify-between">
                                        <span className="font-medium text-gray-500 dark:text-gray-400">
                                            {t.availabilityType}:
                                        </span>
                                        <span className="font-semibold text-gray-900 dark:text-white">
                                            {deleteTarget.avail.type ===
                                            'custom'
                                                ? t.singleDate
                                                : t.recurringWeekly}
                                        </span>
                                    </div>
                                    <div className="flex items-center justify-between">
                                        <span className="font-medium text-gray-500 dark:text-gray-400">
                                            {deleteTarget.avail.type ===
                                            'custom'
                                                ? t.date
                                                : t.dateDay}
                                            :
                                        </span>
                                        <span className="font-semibold text-gray-900 dark:text-white">
                                            {deleteTarget.avail.type ===
                                            'custom'
                                                ? deleteTarget.dateStr
                                                : daysMap[lang][
                                                      deleteTarget.avail
                                                          .day_of_week as keyof (typeof daysMap)['en']
                                                  ] ||
                                                  deleteTarget.avail.day_of_week}
                                        </span>
                                    </div>
                                </>
                            )}

                            {deleteTarget.type === 'clear_day' && (
                                <div className="flex items-center justify-between">
                                    <span className="font-medium text-gray-500 dark:text-gray-400">
                                        {t.date}:
                                    </span>
                                    <span className="font-bold text-gray-900 dark:text-white">
                                        {deleteTarget.dayLabel} (
                                        {deleteTarget.dateStr})
                                    </span>
                                </div>
                            )}

                            {deleteTarget.type === 'clear_days' && (
                                <div>
                                    <span className="font-medium text-gray-500 dark:text-gray-400">
                                        {t.selectedDays}:
                                    </span>
                                    <div className="mt-1.5 flex max-h-24 flex-wrap gap-1.5 overflow-y-auto">
                                        {deleteTarget.dates.map((d) => (
                                            <span
                                                key={d}
                                                className="rounded-md border bg-white px-2 py-0.5 text-xs font-semibold text-gray-800 shadow-xs dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200"
                                            >
                                                {d}
                                            </span>
                                        ))}
                                    </div>
                                </div>
                            )}
                        </div>

                        {/* Option C Selector for Recurring Schedules */}
                        {((deleteTarget.type === 'slot' &&
                            deleteTarget.avail?.type === 'recurring') ||
                            (deleteTarget.type === 'range' &&
                                deleteTarget.avail?.type === 'recurring') ||
                            (deleteTarget.type === 'block' &&
                                deleteTarget.avail?.type === 'recurring') ||
                            (deleteTarget.type === 'clear_day' &&
                                deleteTarget.hasRecurring) ||
                            (deleteTarget.type === 'clear_days' &&
                                deleteTarget.hasRecurring)) && (
                            <div className="mb-5 space-y-2">
                                <p className="text-xs font-bold tracking-wider text-gray-700 uppercase dark:text-gray-300">
                                    {t.recurringScopeTitle}
                                </p>
                                <div className="space-y-2">
                                    {/* Option 1: Date only (Recommended) */}
                                    <label
                                        className={`flex cursor-pointer items-start gap-3 rounded-2xl border p-3 transition-all ${
                                            deleteScope === 'date_only'
                                                ? 'border-brand-brown/60 bg-brand-lightblue/20 ring-1 ring-brand-brown/50 dark:border-brand-lightblue dark:bg-brand-lightblue/10'
                                                : 'border-gray-200 bg-white hover:bg-gray-50 dark:border-white/10 dark:bg-white/5'
                                        }`}
                                    >
                                        <input
                                            type="radio"
                                            name="delete_scope"
                                            value="date_only"
                                            checked={deleteScope === 'date_only'}
                                            onChange={() =>
                                                setDeleteScope('date_only')
                                            }
                                            className="mt-0.5 h-4 w-4 text-brand-brown focus:ring-brand-brown"
                                        />
                                        <div className="flex-1 text-xs">
                                            <div className="font-bold text-gray-900 dark:text-white">
                                                {t.scopeDateOnly}
                                            </div>
                                            <div className="mt-0.5 text-gray-500 dark:text-gray-400">
                                                {t.scopeDateOnlyDesc}
                                            </div>
                                        </div>
                                    </label>

                                    {/* Option 2: All weeks */}
                                    <label
                                        className={`flex cursor-pointer items-start gap-3 rounded-2xl border p-3 transition-all ${
                                            deleteScope === 'all_weeks'
                                                ? 'border-rose-400 bg-rose-50/50 ring-1 ring-rose-400 dark:border-rose-800 dark:bg-rose-950/20'
                                                : 'border-gray-200 bg-white hover:bg-gray-50 dark:border-white/10 dark:bg-white/5'
                                        }`}
                                    >
                                        <input
                                            type="radio"
                                            name="delete_scope"
                                            value="all_weeks"
                                            checked={deleteScope === 'all_weeks'}
                                            onChange={() =>
                                                setDeleteScope('all_weeks')
                                            }
                                            className="mt-0.5 h-4 w-4 text-rose-600 focus:ring-rose-500"
                                        />
                                        <div className="flex-1 text-xs">
                                            <div className="font-bold text-rose-700 dark:text-rose-300">
                                                {t.scopeAllWeeks}
                                            </div>
                                            <div className="mt-0.5 text-gray-500 dark:text-gray-400">
                                                {t.scopeAllWeeksDesc}
                                            </div>
                                        </div>
                                    </label>
                                </div>
                            </div>
                        )}

                        {/* Option to keep booked sessions (Safe Clear) */}
                        {deleteTarget.type !== 'slot' ? (
                            <div className="mb-5 space-y-2">
                                <label className="flex cursor-pointer items-start gap-2.5 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-3 transition-colors dark:border-emerald-900/50 dark:bg-emerald-950/20">
                                    <input
                                        type="checkbox"
                                        checked={keepBookedSessions}
                                        onChange={(e) =>
                                            setKeepBookedSessions(
                                                e.target.checked,
                                            )
                                        }
                                        className="mt-0.5 h-4 w-4 rounded-md border-gray-300 text-emerald-600 focus:ring-emerald-500"
                                    />
                                    <div className="text-xs">
                                        <div className="flex items-center gap-1.5 font-bold text-emerald-950 dark:text-emerald-200">
                                            <ShieldCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                                            <span>{t.keepBookedLabel}</span>
                                        </div>
                                        <p className="mt-0.5 text-emerald-800/80 dark:text-emerald-400">
                                            {t.keepBookedDesc}
                                        </p>
                                    </div>
                                </label>
                                {!keepBookedSessions && (
                                    <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50/80 p-2.5 text-[11px] text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-300">
                                        <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
                                        <span>{t.cannotRemoveBookedNotice}</span>
                                    </div>
                                )}
                            </div>
                        ) : (
                            <div className="mb-5 flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50/80 p-3 text-xs text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-300">
                                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700 dark:text-amber-400" />
                                <span>{t.singleSlotBookedNotice}</span>
                            </div>
                        )}

                        {/* Modal Actions */}
                        <div className="flex items-center justify-end gap-2.5">
                            <Button
                                variant="outline"
                                onClick={() => setDeleteTarget(null)}
                                disabled={isDeleting}
                                className="rounded-xl font-medium"
                            >
                                {t.cancel}
                            </Button>
                            <Button
                                variant="destructive"
                                onClick={executeConfirmDelete}
                                disabled={isDeleting}
                                className="flex items-center gap-2 rounded-xl font-semibold shadow-md shadow-rose-600/20"
                            >
                                {isDeleting ? (
                                    <>
                                        <Loader2 className="h-4 w-4 animate-spin" />
                                        {t.removing}
                                    </>
                                ) : (
                                    <>
                                        <Trash2 className="h-4 w-4" />
                                        {t.confirmRemoval}
                                    </>
                                )}
                            </Button>
                        </div>
                    </div>
                </div>
            )}

            {/* Clear Days Bulk Action Modal */}
            {isClearDaysModalOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
                    <div className="w-full max-w-lg animate-in rounded-2xl border border-gray-100 bg-white p-6 shadow-2xl duration-150 zoom-in-95 fade-in dark:border-white/10 dark:bg-card dark:text-white">
                        <div className="mb-4 flex items-center justify-between border-b pb-3 dark:border-white/10">
                            <div className="flex items-center gap-2">
                                <Trash2 className="h-5 w-5 text-rose-600" />
                                <h3 className="text-base font-bold text-gray-900 dark:text-white">
                                    {t.clearDaysTitle}
                                </h3>
                            </div>
                            <button
                                onClick={() => setIsClearDaysModalOpen(false)}
                                className="rounded-full p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-600 dark:hover:bg-white/10 dark:hover:text-white"
                            >
                                <X className="h-5 w-5" />
                            </button>
                        </div>

                        <p className="mb-4 text-xs text-gray-600 dark:text-gray-400">
                            {t.clearDaysDesc}
                        </p>

                        {/* Quick Selection Helpers */}
                        <div className="mb-3 flex flex-wrap gap-2 text-xs">
                            <button
                                type="button"
                                onClick={handleSelectAllDaysWithSlots}
                                className="rounded-lg border border-brand-brown/30 bg-brand-lightblue/20 px-2.5 py-1 font-semibold text-brand-brown hover:bg-brand-lightblue/30 dark:border-brand-yellow/30 dark:bg-white/10 dark:text-brand-yellow"
                            >
                                {t.selectAllWithSlots}
                            </button>
                            <button
                                type="button"
                                onClick={() => setSelectedDaysToClear([])}
                                className="rounded-lg border border-gray-200 bg-gray-50 px-2.5 py-1 font-medium text-gray-600 hover:bg-gray-100 dark:border-white/10 dark:bg-white/5 dark:text-slate-200"
                            >
                                {t.deselectAll}
                            </button>
                        </div>

                        {/* Scrollable Days List */}
                        <div className="max-h-64 space-y-1.5 overflow-y-auto pr-1">
                            {upcomingDaysList.map((item) => {
                                const isChecked =
                                    selectedDaysToClear.includes(item.dateStr);
                                return (
                                    <label
                                        key={item.dateStr}
                                        className={`flex cursor-pointer items-center justify-between rounded-xl border p-2.5 text-xs transition-all ${
                                            isChecked
                                                ? 'border-rose-300 bg-rose-50/50 dark:border-rose-900 dark:bg-rose-950/20'
                                                : 'border-gray-200 bg-white hover:bg-gray-50 dark:border-white/10 dark:bg-white/5'
                                        }`}
                                    >
                                        <div className="flex items-center gap-2.5">
                                            <input
                                                type="checkbox"
                                                checked={isChecked}
                                                onChange={(e) => {
                                                    if (e.target.checked) {
                                                        setSelectedDaysToClear(
                                                            (prev) => [
                                                                ...prev,
                                                                item.dateStr,
                                                            ],
                                                        );
                                                    } else {
                                                        setSelectedDaysToClear(
                                                            (prev) =>
                                                                prev.filter(
                                                                    (d) =>
                                                                        d !==
                                                                        item.dateStr,
                                                                ),
                                                        );
                                                    }
                                                }}
                                                className="h-4 w-4 rounded-md border-gray-300 text-rose-600 focus:ring-rose-500"
                                            />
                                            <div>
                                                <span className="font-bold text-gray-900 dark:text-white">
                                                    {item.dayLabel}
                                                </span>
                                                <span className="ml-1.5 text-gray-500 dark:text-gray-400">
                                                    ({item.dateStr})
                                                </span>
                                            </div>
                                        </div>
                                        <div>
                                            {item.slotCount > 0 ? (
                                                <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                                                    {item.slotCount}{' '}
                                                    {t.slotsCount}
                                                </span>
                                            ) : (
                                                <span className="text-[11px] text-gray-400">
                                                    {t.noAvailabilityOnDay}
                                                </span>
                                            )}
                                        </div>
                                    </label>
                                );
                            })}
                        </div>

                        {/* Modal Actions */}
                        <div className="mt-5 flex items-center justify-end gap-2.5 border-t pt-4 dark:border-gray-800">
                            <Button
                                variant="outline"
                                onClick={() => setIsClearDaysModalOpen(false)}
                                className="rounded-xl font-medium"
                            >
                                {t.cancel}
                            </Button>
                            <Button
                                variant="destructive"
                                disabled={selectedDaysToClear.length === 0}
                                onClick={handleProceedClearSelectedDays}
                                className="flex items-center gap-1.5 rounded-xl font-semibold shadow-md shadow-rose-600/20"
                            >
                                <Trash2 className="h-4 w-4" />
                                {t.clearDays} ({selectedDaysToClear.length})
                            </Button>
                        </div>
                    </div>
                </div>
            )}
        </>
    );
}

Availability.layout = {
    breadcrumbs: [{ title: 'availability', href: '/teacher/availability' }],
};
