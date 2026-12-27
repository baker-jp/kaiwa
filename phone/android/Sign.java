import com.android.apksig.*;
import java.io.*;
import java.nio.file.*;
import java.security.*;
import java.security.cert.X509Certificate;
import java.util.*;
import java.util.zip.*;

/** Puts the code into the package, lines it up and signs it. */
public class Sign {
  public static void main(String[] a) throws Exception {
    File mid = new File(a[0] + ".mid"); try (ZipFile z = new ZipFile(a[0]); Out o = new Out(new FileOutputStream(mid))) { for (Enumeration<? extends ZipEntry> e = z.entries(); e.hasMoreElements(); ) { ZipEntry x = e.nextElement(); o.add(x.getName().replace('\\', '/') /* the packing tool writes page\\phone.html on Windows, which no phone finds */, z.getInputStream(x).readAllBytes(), x.getMethod() == ZipEntry.STORED); } o.add("classes.dex", Files.readAllBytes(Path.of(a[1])), false); }
    char[] p = Files.readString(Path.of(a[3])).trim().toCharArray(); KeyStore k = KeyStore.getInstance("PKCS12"); try (InputStream i = new FileInputStream(a[2])) { k.load(i, p); } String n = k.aliases().nextElement();
    ApkSigner.SignerConfig c = new ApkSigner.SignerConfig.Builder("kaiwa", (PrivateKey) k.getKey(n, p), List.of((X509Certificate) k.getCertificate(n))).build(); new ApkSigner.Builder(List.of(c)).setInputApk(mid).setOutputApk(new File(a[4])).setMinSdkVersion(26).setV1SigningEnabled(false).setV2SigningEnabled(true).setV3SigningEnabled(true).build().sign();
    ApkVerifier.Result r = new ApkVerifier.Builder(new File(a[4])).setMinCheckedPlatformVersion(26).build().verify(); System.out.println("signed: " + r.isVerified() + (r.getErrors().isEmpty() ? "" : " " + r.getErrors())); if (!r.isVerified()) System.exit(1);
  }
  static class Out extends ZipOutputStream { // entries that are not packed start at a multiple of four, as Android wants it
    private final Count c; Out(OutputStream o) { this(new Count(o)); } private Out(Count c) { super(c); this.c = c; }
    void add(String n, byte[] d, boolean plain) throws IOException { ZipEntry e = new ZipEntry(n); e.setTime(315619200000L); if (plain) { CRC32 r = new CRC32(); r.update(d); e.setMethod(ZipEntry.STORED); e.setSize(d.length); e.setCompressedSize(d.length); e.setCrc(r.getValue()); flush(); int pad = (int) ((4 - (c.n + 30 + n.getBytes("UTF-8").length) % 4) % 4); if (pad > 0) e.setExtra(pad(pad)); } putNextEntry(e); write(d); closeEntry(); }
    private static byte[] pad(int k) { int l = k + 4; byte[] b = new byte[l]; b[0] = 0x35; b[1] = (byte) 0xd9; b[2] = (byte) (l - 4); return b; }
  }
  static class Count extends FilterOutputStream { long n; Count(OutputStream o) { super(o); } @Override public void write(int b) throws IOException { out.write(b); n++; } @Override public void write(byte[] b, int s, int l) throws IOException { out.write(b, s, l); n += l; } }
}
