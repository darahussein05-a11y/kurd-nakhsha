package app.reymin.navigation;
import android.app.Activity;
import android.os.Bundle;
import android.webkit.*;
import android.net.Uri;
import android.content.*;
import android.view.*;
import java.io.*;
import java.util.*;
public class Main extends Activity{
 static final String BASE="https://kurd-nakhsha.vercel.app";
 WebView web;GeolocationPermissions.Callback geo;String orig;PermissionRequest mic;
 boolean trusted(Uri u){return u!=null&&"https".equals(u.getScheme())&&"kurd-nakhsha.vercel.app".equals(u.getHost())&&(u.getPort()==-1||u.getPort()==443);}
 boolean can(String p){return checkSelfPermission("android.permission."+p)==0;}
 protected void onCreate(Bundle state){
 super.onCreate(state);
 web=new WebView(this);setContentView(web);
 web.setOnApplyWindowInsetsListener((v,i)->{v.setPadding(i.getSystemWindowInsetLeft(),i.getSystemWindowInsetTop(),i.getSystemWindowInsetRight(),i.getSystemWindowInsetBottom());return i;});
 WebSettings s=web.getSettings();s.setJavaScriptEnabled(true);s.setDomStorageEnabled(true);s.setGeolocationEnabled(true);s.setAllowFileAccess(false);s.setAllowContentAccess(false);s.setUserAgentString(s.getUserAgentString()+" ReyMinAndroid");
 web.setWebViewClient(new WebViewClient(){
 public boolean shouldOverrideUrlLoading(WebView w,WebResourceRequest r){
 Uri u=r.getUrl();if(trusted(u))return false;
 if("reymin".equals(u.getScheme())&&"voice".equals(u.getHost())&&r.isForMainFrame()&&r.hasGesture()&&trusted(Uri.parse(w.getUrl()))){
 try{Intent i=new Intent(android.speech.RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
 i.putExtra(android.speech.RecognizerIntent.EXTRA_LANGUAGE_MODEL,"free_form");
 i.putExtra(android.speech.RecognizerIntent.EXTRA_LANGUAGE,u.getLastPathSegment());
 startActivityForResult(i,3);}catch(Exception e){w.evaluateJavascript("say('دەنگ بەردەست نییە')",null);}return true;}
 if("https".equals(u.getScheme())&&r.isForMainFrame())try{startActivity(new Intent(Intent.ACTION_VIEW,u));}catch(Exception e){}
 return true;}
 public WebResourceResponse shouldInterceptRequest(WebView w,WebResourceRequest r){
 Uri u=r.getUrl();if(!trusted(u)||!"GET".equals(r.getMethod()))return null;
 String path=u.getPath();if("/".equals(path))path="/index.html";
 if(!path.matches("/(vendor/)?[A-Za-z0-9_.-]+")||path.contains(".."))return null;
 String type=path.endsWith(".html")?"text/html":path.endsWith(".css")?"text/css":path.endsWith(".js")?"application/javascript":path.endsWith(".png")?"image/png":path.endsWith(".svg")?"image/svg+xml":path.endsWith(".webmanifest")?"application/manifest+json":"application/octet-stream";
 try{return new WebResourceResponse(type,type.startsWith("text")||type.endsWith("javascript")?"UTF-8":null,getAssets().open(path.substring(1)));}catch(Exception e){return null;}
 }
 });
 web.setWebChromeClient(new WebChromeClient(){
 public void onGeolocationPermissionsShowPrompt(String origin,GeolocationPermissions.Callback cb){
 if(!trusted(Uri.parse(origin))){cb.invoke(origin,false,false);return;}
 if(can("ACCESS_COARSE_LOCATION")||can("ACCESS_FINE_LOCATION")){cb.invoke(origin,true,false);return;}
 if(geo!=null){cb.invoke(origin,false,false);return;}
 geo=cb;orig=origin;requestPermissions(new String[]{"android.permission.ACCESS_COARSE_LOCATION","android.permission.ACCESS_FINE_LOCATION"},1);}
 public void onPermissionRequest(PermissionRequest p){
 if(!trusted(p.getOrigin())||!Arrays.asList(p.getResources()).contains(PermissionRequest.RESOURCE_AUDIO_CAPTURE)||mic!=null){p.deny();return;}
 if(can("RECORD_AUDIO"))p.grant(new String[]{PermissionRequest.RESOURCE_AUDIO_CAPTURE});
 else{mic=p;requestPermissions(new String[]{"android.permission.RECORD_AUDIO"},2);}
 }
 public void onPermissionRequestCanceled(PermissionRequest p){if(mic==p)mic=null;}
 });
 web.loadUrl(BASE+"/");
 }
 public void onRequestPermissionsResult(int code,String[] names,int[] result){
 super.onRequestPermissionsResult(code,names,result);
 if(code==1&&geo!=null){geo.invoke(orig,can("ACCESS_FINE_LOCATION")||can("ACCESS_COARSE_LOCATION"),false);geo=null;}
 if(code==2&&mic!=null){if(can("RECORD_AUDIO"))mic.grant(new String[]{PermissionRequest.RESOURCE_AUDIO_CAPTURE});else mic.deny();mic=null;}
 }
 protected void onActivityResult(int code,int result,Intent data){
 super.onActivityResult(code,result,data);
 if(code!=3||result!=RESULT_OK||data==null||!trusted(Uri.parse(web.getUrl())))return;
 ArrayList<String> words=data.getStringArrayListExtra(android.speech.RecognizerIntent.EXTRA_RESULTS);
 if(words!=null&&!words.isEmpty())web.evaluateJavascript("document.getElementById('q').value="+org.json.JSONObject.quote(words.get(0))+";document.querySelector('form').requestSubmit()",null);
 }
 public void onBackPressed(){if(web.canGoBack())web.goBack();else super.onBackPressed();}
 protected void onPause(){web.onPause();super.onPause();}
 protected void onResume(){super.onResume();web.onResume();}
 protected void onDestroy(){web.destroy();super.onDestroy();}
}
