import {test,expect} from '@playwright/test';
test('operational login, mobile layout, role-scoped records and logout',async({page})=>{
 await page.goto('/');
 await page.getByLabel('Email',{exact:true}).fill(process.env.SOCIET_E2E_EMAIL!);
 await page.getByLabel('Kata sandi',{exact:true}).fill(process.env.SOCIET_E2E_PASSWORD!);
 await page.getByRole('button',{name:'Masuk',exact:true}).click();
 await expect(page.getByRole('button',{name:'Keluar',exact:true})).toBeVisible();
 await expect(page.getByRole('heading',{name:'Peta pengangkutan'})).toBeVisible();
 await expect(page.getByText('Data server diperbarui',{exact:false})).toBeVisible({timeout:20000});
 await page.getByRole('button',{name:'Tindakan',exact:true}).click();
 await page.getByLabel('Pilih pekerjaan').selectOption('Daftarkan warga / mitra');
 await expect(page.getByLabel('Latitude terkonfirmasi')).toBeVisible();
 await page.getByLabel('Cari tindakan').fill('rekonsiliasi');
 await expect(page.getByRole('option',{name:'Ajukan rekonsiliasi FIFO historis'})).toBeAttached();
 await page.getByLabel('Cari tindakan').clear();
 const work=page.getByLabel('Pilih pekerjaan');
 const actionLabels=(await work.locator('option').allTextContents()).filter(x=>x!=='Pilih tindakan');
 expect(actionLabels.length).toBeGreaterThan(30);
 for(const label of actionLabels){
  await work.selectOption({label});
  await expect(page.getByRole('heading',{level:3,name:label,exact:true})).toBeVisible();
  await expect(page.getByRole('button',{name:'Simpan ke server',exact:true})).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth+1),label).toBe(false);
 }
 await page.getByRole('button',{name:'Data',exact:true}).click();
 const modules=page.getByRole('combobox',{name:'Modul',exact:true});
 const moduleLabels=await modules.locator('option').allTextContents();
 expect(moduleLabels.length).toBeGreaterThan(20);
 for(const label of moduleLabels){
  await modules.selectOption({label});
  await expect(modules).toHaveValue(label);
  await expect(page.getByRole('status').filter({hasText:/\d+ dari \d+ catatan/})).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth+1),label).toBe(false);
 }
 await page.getByRole('combobox',{name:'Modul',exact:true}).selectOption('Ringkasan rekonsiliasi');
 await expect(page.getByRole('heading',{name:'Rekonsiliasi transaksi tercatat',exact:true})).toBeVisible();
 await page.getByRole('combobox',{name:'Modul',exact:true}).selectOption('Warga');
 await page.getByLabel('Cari data').fill('no-match-synthetic');
 await expect(page.getByText('Tidak ada hasil yang cocok.')).toBeVisible();
 const overflow=await page.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth+1);
 expect(overflow).toBe(false);
 await page.getByRole('button',{name:'Keluar',exact:true}).click();
 await expect(page.getByRole('button',{name:'Masuk',exact:true})).toBeVisible();
});
