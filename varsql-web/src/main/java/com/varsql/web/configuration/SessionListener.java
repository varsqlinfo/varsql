package com.varsql.web.configuration;
import javax.servlet.annotation.WebListener;
import javax.servlet.http.HttpSessionEvent;
import javax.servlet.http.HttpSessionListener;

@WebListener
public class SessionListener implements HttpSessionListener {

    @Override
    public void sessionCreated(HttpSessionEvent event) {
        event.getSession().setMaxInactiveInterval(1440);
    }

    @Override
    public void sessionDestroyed(HttpSessionEvent event) {
        //System.out.println("==== Session is destroyed ====");
    }
}