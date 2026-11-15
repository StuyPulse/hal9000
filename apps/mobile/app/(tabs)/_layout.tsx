import React from 'react';
import {Tabs,Redirect} from 'expo-router';
import {useApp} from '../../src/core/context';
import {AppIcon} from '../../src/components/ui';
import {Loading} from '../../src/components/Screen';

const tabs=[['index','Home','home'],['schedule','Schedule','schedule'],['summary','Summary','stats'],['more','More','more']] as const;

// The icon renders bare: React Navigation sizes the icon box itself, and a padded wrapper
// left Android no room to draw the glyph. Tab labels keep a fixed size so the largest text
// settings neither truncate them nor push them onto the gesture bar.
export default function TabLayout(){
 const {ready,viewer,theme}=useApp();
 if(!ready)return <Loading/>;
 if(!viewer)return <Redirect href="/login"/>;
 return <Tabs screenOptions={{headerStyle:{backgroundColor:theme.bg},headerTintColor:theme.text,headerShadowVisible:false,headerTitleAllowFontScaling:false,tabBarAllowFontScaling:false,tabBarStyle:{backgroundColor:theme.bg,borderTopColor:theme.line},tabBarActiveTintColor:theme.tint,tabBarInactiveTintColor:theme.muted,tabBarLabelStyle:{fontSize:11}}}>
  {tabs.map(([name,title,icon])=><Tabs.Screen key={name} name={name} options={{title,headerShown:name!=='index',tabBarIcon:({color})=><AppIcon name={icon} color={color}/>}}/>)}
 </Tabs>;
}
