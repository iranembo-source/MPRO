export function HelpSection() {
  return (
    <div className="mx-auto max-w-[1160px] px-6 py-14 space-y-14">
      <section id="standards" className="border-t border-slate-200 pt-10 scroll-mt-24">
        <div className="max-w-2xl">
          <h2 className="text-2xl font-bold text-slate-900">اصول و استانداردهای تضمین‌شده</h2>
          <p className="mt-2 text-sm leading-7 text-slate-600">
            برای اینکه زیرنویس خروجی کاملاً با فیلم هماهنگ بماند و شبیه کار یک ویراستار حرفه‌ای
            به نظر برسد، این قواعد به‌صورت سیستمی اعمال می‌شوند.
          </p>
        </div>

        <div className="mt-8 grid grid-cols-1 gap-x-10 gap-y-8 md:grid-cols-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">۰۱. زمان‌بندی قفل‌شده</h3>
            <p className="mt-2 text-sm leading-7 text-slate-600">
              شماره‌ی هر بلوک و تایم‌کدهای آغاز و پایان هرگز به هوش مصنوعی ارسال نمی‌شوند و فقط
              متن دیالوگ بازنویسی شده و سپس سر جای دقیق خودش نشانده می‌شود.
            </p>
          </div>
          <div>
            <h3 className="text-sm font-semibold text-slate-900">۰۲. هم‌ترازی دقیق و تلاش مجدد</h3>
            <p className="mt-2 text-sm leading-7 text-slate-600">
              اگر تعداد خطوط خروجی حتی یک بلوک با ورودی اختلاف داشته باشد، سرور به‌صورت خودکار
              و تا سه بار درخواست را اصلاح و تکرار می‌کند تا هیچ دیالوگی جابه‌جا نشود.
            </p>
          </div>
          <div>
            <h3 className="text-sm font-semibold text-slate-900">۰۳. انسجام با پنجره‌ی زمینه</h3>
            <p className="mt-2 text-sm leading-7 text-slate-600">
              فایل به دسته‌های کوچک تقسیم می‌شود و چند بلوک قبل و بعد به‌عنوان زمینه همراه هر
              دسته می‌رود تا لحن شخصیت‌ها و معنای جملات پیوسته حفظ شود.
            </p>
          </div>
          <div>
            <h3 className="text-sm font-semibold text-slate-900">۰۴. نگارش و خط‌بندی استاندارد</h3>
            <p className="mt-2 text-sm leading-7 text-slate-600">
              نیم‌فاصله‌های فارسی اصلاح می‌شوند، حروف «ي» و «ك» عربی یکدست می‌شوند و متن‌ها تا حد
              امکان در حداکثر ۲ خط و حدود ۴۲ کاراکتر در هر خط چیده می‌شوند.
            </p>
          </div>
          <div>
            <h3 className="text-sm font-semibold text-slate-900">۰۵. حفظ تگ‌ها و نشانه‌های صوتی</h3>
            <p className="mt-2 text-sm leading-7 text-slate-600">
              تگ‌های فنی مثل <span dir="ltr" className="font-mono text-xs">&lt;i&gt;</span>،{' '}
              <span dir="ltr" className="font-mono text-xs">♪</span> و [موسیقی] پایش می‌شوند و
              اگر موردی جا افتاده باشد بلافاصله در ستون ویرایش مشخص می‌شود.
            </p>
          </div>
          <div>
            <h3 className="text-sm font-semibold text-slate-900">۰۶. امنیت کلید و ذخیره در مرورگر</h3>
            <p className="mt-2 text-sm leading-7 text-slate-600">
              کلید API فقط روی سرور خوانده می‌شود و پیشرفت کار به‌صورت خودکار داخل مرورگر شما
              ذخیره می‌شود تا با بستن صفحه هیچ زحمتی هدر نرود.
            </p>
          </div>
        </div>
      </section>

      <section id="guide" className="border-t border-slate-200 pt-10 scroll-mt-24">
        <div className="max-w-2xl">
          <h2 className="text-2xl font-bold text-slate-900">راهنمای سریع در چهار قدم</h2>
        </div>

        <ol className="mt-6 grid grid-cols-1 gap-6 md:grid-cols-4 text-sm leading-7 text-slate-600">
          <li>
            <span className="block font-semibold text-slate-900 mb-1">۱. آپلود فایل SRT</span>
            فایل زیرنویس را حتی با انکودینگ قدیمی Windows-1256 بکشید و رها کنید.
          </li>
          <li>
            <span className="block font-semibold text-slate-900 mb-1">۲. تنظیم لحن و بررسی هزینه</span>
            لحن محاوره‌ای یا رسمی را انتخاب کنید و هزینه‌ی تقریبی را پیش از شروع ببینید.
          </li>
          <li>
            <span className="block font-semibold text-slate-900 mb-1">۳. بازنویسی زنده</span>
            در حین کار می‌توانید هر زمان توقف بزنید و بعداً از همان‌جا ادامه دهید.
          </li>
          <li>
            <span className="block font-semibold text-slate-900 mb-1">۴. اصلاح دستی و دانلود</span>
            خط‌های دلخواه را در پیش‌نمایش دوستونی ویرایش و فایل نهایی UTF-8 را دانلود کنید.
          </li>
        </ol>
      </section>
    </div>
  );
}
